/* =====================================================================================
   PAYMENT SERVICE

   Thin gateway abstraction for the Finance payment module. Real gateway credentials
   stay out of the browser; until Cloud Functions expose live gateway providers this
   service creates auditable local payment-link records and reports limited mode.
===================================================================================== */
const PaymentService = (function(){
  const PROVIDERS = [
    { key:'zanaco', label:'Zanaco', method:'Bank', bank:'Zanaco' },
    { key:'absa', label:'Absa', method:'Bank', bank:'Absa' },
    { key:'stanbic', label:'Stanbic', method:'Bank', bank:'Stanbic' },
    { key:'fnb', label:'FNB', method:'Bank', bank:'FNB' },
    { key:'visa', label:'Visa', method:'Visa', bank:'Card Network' },
    { key:'mastercard', label:'Mastercard', method:'Mastercard', bank:'Card Network' },
    { key:'airtel_money', label:'Airtel Money', method:'Airtel Money', bank:'Airtel Money' },
    { key:'mtn_momo', label:'MTN MoMo', method:'MTN MoMo', bank:'MTN MoMo' }
  ];

  function defaultSettings(){
    const gateways = {};
    PROVIDERS.forEach(p=> gateways[p.key] = { enabled:true, publicName:p.label, webhookUrl:'', merchantId:'', mode:'sandbox' });
    return {
      gateways,
      receiptPrefix:'RCPT',
      smsProvider:{ enabled:false, name:'', senderId:'' },
      emailProvider:{ enabled:false, fromName:'', replyTo:'' },
      updatedAt:Date.now()
    };
  }

  function mergeSettings(saved){
    const base = defaultSettings();
    saved = saved || {};
    const out = Object.assign({}, base, saved);
    out.gateways = Object.assign({}, base.gateways, saved.gateways || {});
    PROVIDERS.forEach(p=> out.gateways[p.key] = Object.assign({}, base.gateways[p.key], (saved.gateways && saved.gateways[p.key]) || {}));
    return out;
  }

  async function getSettings(){
    return mergeSettings(await DB.get('paymentSettings', null));
  }

  async function saveSettings(settings){
    settings.updatedAt = Date.now();
    await DB.set('paymentSettings', mergeSettings(settings));
    await logAction('Updated payment gateway settings');
  }

  function providerByKey(key){
    return PROVIDERS.find(p=>p.key===key) || PROVIDERS[0];
  }

  function statusForProvider(provider, settings){
    const caps = (window.FB && FB.getCapabilities) ? FB.getCapabilities() : {};
    const cfg = settings.gateways[provider.key] || {};
    if(!cfg.enabled) return { status:'Disabled', detail:'Gateway hidden from parent payment options.' };
    if(caps.automaticPaymentVerification) return { status:'Online', detail:'Cloud verification enabled.' };
    if(caps.cloudFunctions) return { status:'Cloud Ready', detail:'Functions are deployed; gateway credentials/webhooks still need provider setup.' };
    return { status:'Manual Mode', detail:'Available for payment links and manual verification only.' };
  }

  function newReference(providerKey){
    return (providerKey || 'pay').toUpperCase().replace(/[^A-Z0-9]+/g,'').slice(0,10) + '-' + Date.now().toString(36).toUpperCase();
  }

  async function createPaymentLink({ student, classKey, amount, gatewayKey, reference, remarks }){
    const settings = await getSettings();
    const provider = providerByKey(gatewayKey);
    const cfg = settings.gateways[provider.key] || {};
    if(!cfg.enabled) return { ok:false, error: provider.label + ' is disabled in payment settings.' };
    const ref = (reference || newReference(provider.key)).trim();
    const token = btoa(JSON.stringify({ sid:student.id, ck:classKey, amount:+amount || 0, gateway:provider.key, ref })).replace(/=+$/,'');
    const base = location.href.split('#')[0].split('?')[0];
    const url = base + '?pay=' + encodeURIComponent(token);
    const link = {
      id:'plink_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2,7),
      studentId:student.id,
      studentName:student.name,
      admNo:student.admNo || '',
      classKey,
      amount:+amount || 0,
      gatewayKey:provider.key,
      gateway:provider.label,
      method:provider.method,
      bank:provider.bank,
      reference:ref,
      remarks:remarks || '',
      status:'Pending',
      url,
      createdAt:Date.now(),
      createdBy:(App.session && App.session.name) || 'System',
      audit:[{
        ts:Date.now(),
        action:'Created',
        user:(App.session && App.session.name) || 'System',
        role:(App.session && App.session.role) || '',
        note:'Payment link generated'
      }]
    };
    const links = await DB.get(`paymentLinks:${App.currentTermId}`, []);
    links.unshift(link);
    if(links.length > 300) links.length = 300;
    await DB.set(`paymentLinks:${App.currentTermId}`, links);
    await logAction(`Generated payment link ${ref} for ${student.name}`);
    return { ok:true, link, mode:(window.FB && FB.getCapabilities && FB.getCapabilities().automaticPaymentVerification) ? 'automatic' : 'limited' };
  }

  async function listLinks(termId){
    return await DB.get(`paymentLinks:${termId}`, []);
  }

  function gatewayOptions(settings){
    settings = mergeSettings(settings);
    return PROVIDERS.filter(p=> settings.gateways[p.key] && settings.gateways[p.key].enabled);
  }

  return { PROVIDERS, defaultSettings, getSettings, saveSettings, providerByKey, statusForProvider, createPaymentLink, listLinks, gatewayOptions, newReference };
})();
