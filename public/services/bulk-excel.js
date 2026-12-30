/* Shared workbook import/export for repeatable Secretarial Office registers. */
const BulkExcel = (function(){
  function schema(workspaceKey){
    const workspace = SECRETARIAL_WORKSPACES[workspaceKey];
    return workspace ? workspace.fields.map(field=>Object.assign({},field)) : [];
  }

  function clean(value){
    return String(value === undefined || value === null ? '' : value).trim();
  }

  function keyFor(fields){
    const preferred = ['id','staffId','admissionNo','reference','sku','assetNo'];
    return preferred.find(key=>fields.some(field=>field.key===key)) || (fields.find(field=>field.required) || fields[0] || {}).key;
  }

  function normaliseHeader(value){
    return clean(value).toLowerCase().replace(/[^a-z0-9]/g,'');
  }

  function downloadTemplate(workspaceKey){
    if(typeof XLSX==='undefined'){ alert('Excel export library did not load.'); return; }
    const workspace = SECRETARIAL_WORKSPACES[workspaceKey];
    if(!workspace) return;
    const fields = schema(workspaceKey);
    const headers = fields.map(field=>field.label);
    const example = fields.map(field=>field.options && field.options.length ? field.options[0] : '');
    const instructions = [
      ['School',SETTINGS.schoolName || 'School'],
      ['Register',workspace.singular],
      ['Instructions','Keep the column headings unchanged. Complete required fields before import.'],
      ['Unique matching field',keyFor(fields)],
      [],
      ['Field','Required','Type','Allowed values'],
      ...fields.map(field=>[field.label,field.required?'Yes':'No',field.type || 'text',(field.options || []).join(', ')])
    ];
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([['School',SETTINGS.schoolName || 'School'],['Register',workspace.singular],['Instructions','Complete one record per row. Do not delete the header row.'],[],headers,example]);
    const guide = XLSX.utils.aoa_to_sheet(instructions);
    XLSX.utils.book_append_sheet(wb,ws,'Import Template');
    XLSX.utils.book_append_sheet(wb,guide,'Instructions');
    XLSX.writeFile(wb,'secretarial_'+workspaceKey+'_template.xlsx');
  }

  function exportWorkspace(workspaceKey, records){
    if(typeof Export==='undefined') return;
    const fields = schema(workspaceKey);
    const rows = (records || []).map(record=>fields.map(field=>record[field.key] === undefined ? '' : record[field.key]));
    Export.toExcel(fields.map(field=>field.label),rows,'secretarial_'+workspaceKey,'Secretarial '+workspaceKey);
  }

  function findHeaderRow(matrix, fields){
    const aliases = fields.flatMap(field=>[field.key,field.label].map(normaliseHeader));
    let best = {index:0,score:0};
    matrix.slice(0,12).forEach((row,index)=>{
      const score = (row || []).map(normaliseHeader).filter(value=>aliases.includes(value)).length;
      if(score>best.score) best={index,score};
    });
    return best.score ? best.index : 0;
  }

  function parseRows(matrix, fields){
    const headerIndex = findHeaderRow(matrix,fields);
    const sourceHeaders = (matrix[headerIndex] || []).map(clean);
    const aliases = {};
    fields.forEach(field=>{
      aliases[normaliseHeader(field.key)] = field.key;
      aliases[normaliseHeader(field.label)] = field.key;
    });
    const rows = [];
    matrix.slice(headerIndex+1).forEach((sourceRow,index)=>{
      const row = {};
      sourceHeaders.forEach((header,columnIndex)=>{
        const key = aliases[normaliseHeader(header)];
        if(key) row[key] = clean(sourceRow[columnIndex]);
      });
      if(Object.values(row).some(value=>value!=='')) rows.push({row,sourceRow:index+headerIndex+2});
    });
    return rows;
  }

  function validateRows(parsed,fields,existing){
    const required = fields.filter(field=>field.required);
    const uniqueKey = keyFor(fields);
    const seen = {};
    const errors = [];
    const valid = [];
    const existingByKey = {};
    (existing || []).forEach(record=>{
      const value = normaliseHeader(record[uniqueKey]);
      if(value) existingByKey[value] = record;
    });
    parsed.forEach(item=>{
      const row = item.row;
      const rowErrors = [];
      required.forEach(field=>{if(!clean(row[field.key])) rowErrors.push(field.label+' is required');});
      fields.forEach(field=>{
        const value = clean(row[field.key]);
        if(!value) return;
        if(field.options && field.options.length && !field.options.includes(value)) rowErrors.push(field.label+' must be one of: '+field.options.join(', '));
        if(field.type==='email' && !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(value)) rowErrors.push(field.label+' is not a valid email');
        if(field.type==='date' && isNaN(new Date(value).getTime())) rowErrors.push(field.label+' is not a valid date');
        if(field.type==='number' && isNaN(Number(value))) rowErrors.push(field.label+' must be a number');
      });
      const keyValue = normaliseHeader(row[uniqueKey]);
      if(keyValue && seen[keyValue]) rowErrors.push('Duplicate key in this file');
      if(keyValue) seen[keyValue] = true;
      if(rowErrors.length) errors.push({sourceRow:item.sourceRow,values:row,errors:rowErrors});
      else valid.push({sourceRow:item.sourceRow,row,existing:existingByKey[keyValue] || null});
    });
    return {valid,errors,existingByKey,uniqueKey};
  }

  function valueRows(headers,rows){
    return rows.map(item=>'<tr><td>'+secReportEsc(item.sourceRow)+'</td>'+headers.map(header=>'<td>'+secReportEsc(item.values[header.key] || '')+'</td>').join('')+'<td class="sec-import-error">'+secReportEsc(item.errors.join('; '))+'</td></tr>').join('');
  }

  function open(workspaceKey,onComplete){
    const workspace = SECRETARIAL_WORKSPACES[workspaceKey];
    if(!workspace) return;
    const fields = schema(workspaceKey);
    let parsed = [];
    let validation = {valid:[],errors:[],existingByKey:{},uniqueKey:keyFor(fields)};
    let filename = '';
    let existing = [];
    const modal = document.getElementById('modalCard');
    modal.className = 'modal wide';
    modal.innerHTML = '<div class="modal-head"><div><h3>Bulk import: '+secReportEsc(workspace.singular)+'</h3><div class="sub">Upload a completed workbook, review the validation result, then commit the records.</div></div><button class="modal-close" id="bulkClose">&times;</button></div><div class="modal-body"><div class="sec-import-toolbar"><label class="field"><span>Import mode</span><select id="bulkMode"><option value="add">Add new records</option><option value="update">Update matching records</option><option value="upsert">Add and update</option></select></label><label class="field"><span>Workbook</span><input type="file" id="bulkFile" accept=".xlsx,.xls,.csv"></label><button class="btn line sm" id="bulkTemplate">Download template</button><button class="btn line sm" id="bulkPreview">Preview</button></div><div class="sec-import-summary" id="bulkSummary"><span>Choose a workbook to begin.</span></div><div class="sec-import-errors" id="bulkErrors"></div><div class="modal-actions"><button class="btn line sm" id="bulkCancel">Cancel</button><button class="btn sm" id="bulkCommit" disabled>Import valid records</button></div></div>';
    document.getElementById('modalBackdrop').classList.add('open');
    document.getElementById('bulkClose').onclick = closeModal;
    document.getElementById('bulkCancel').onclick = closeModal;
    document.getElementById('bulkTemplate').onclick = ()=>downloadTemplate(workspaceKey);
    optionalChangeTarget('bulkFile').onchange = event=>{filename=(event.target.files[0] && event.target.files[0].name) || '';};
    document.getElementById('bulkPreview').onclick = async ()=>{
      const file = document.getElementById('bulkFile').files[0];
      if(!file){alert('Choose an Excel or CSV file first.');return;}
      if(typeof XLSX==='undefined'){alert('Excel import library did not load.');return;}
      existing = await DB.get(workspace.storageKey,[]);
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer,{type:'array',cellDates:false});
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const matrix = XLSX.utils.sheet_to_json(sheet,{header:1,defval:''});
      parsed = parseRows(matrix,fields);
      validation = validateRows(parsed,fields,existing);
      const duplicateCount = validation.valid.filter(item=>item.existing).length;
      document.getElementById('bulkSummary').innerHTML = '<span><b>'+parsed.length+'</b> rows</span><span class="good-text"><b>'+validation.valid.length+'</b> valid</span><span class="bad-text"><b>'+validation.errors.length+'</b> rejected</span><span class="warn-text"><b>'+duplicateCount+'</b> matching records</span><span>Key: <b>'+secReportEsc(validation.uniqueKey || 'none')+'</b></span>';
      document.getElementById('bulkErrors').innerHTML = validation.errors.length ? '<div class="sec-import-error-head">Validation issues</div><div class="table-wrap"><table class="sec-table"><thead><tr><th>Row</th>'+fields.slice(0,5).map(field=>'<th class="left">'+secReportEsc(field.label)+'</th>').join('')+'<th class="left">Issue</th></tr></thead><tbody>'+valueRows(fields.slice(0,5),validation.errors)+'</tbody></table></div><button class="btn line sm" id="bulkErrorExport">Export error report</button>' : '<div class="sec-import-ok">All uploaded rows passed validation.</div>';
      if(validation.errors.length) document.getElementById('bulkErrorExport').onclick = ()=>Export.toExcel(['Row',...fields.slice(0,5).map(field=>field.label),'Issues'],validation.errors.map(item=>[item.sourceRow,...fields.slice(0,5).map(field=>item.values[field.key] || ''),item.errors.join('; ')]),'secretarial_'+workspaceKey+'_import_errors','Import Errors');
      document.getElementById('bulkCommit').disabled = !validation.valid.length;
    };
    document.getElementById('bulkCommit').onclick = async ()=>{
      const mode = document.getElementById('bulkMode').value;
      if(!validation.valid.length){alert('Preview the workbook and correct validation issues first.');return;}
      const duplicateCount = validation.valid.filter(item=>item.existing).length;
      const rejectedByMode = validation.valid.filter(item=>(mode==='add' && item.existing) || (mode==='update' && !item.existing)).length;
      const commitCount = validation.valid.length - rejectedByMode;
      if(!confirm('Import '+commitCount+' record(s) into '+workspace.singular+'?')) return;
      const snapshot = existing.slice();
      let created=0,updated=0;
      try{
        const records = existing.slice();
        validation.valid.forEach(item=>{
          const match = records.find(record=>validation.uniqueKey && clean(record[validation.uniqueKey]).toLowerCase()===clean(item.row[validation.uniqueKey]).toLowerCase());
          if(mode==='add' && match) return;
          if(mode==='update' && !match) return;
          if(match){
            Object.assign(match,item.row,{updatedAt:Date.now()});
            updated++;
          }else{
            records.push(Object.assign({id:typeof secId==='function'?secId():'sec_'+Date.now().toString(36),createdAt:Date.now()},item.row));
            created++;
          }
        });
        await DB.set(workspace.storageKey,records);
        const history = await DB.get('secretarial:bulkImportHistory',[]);
        history.unshift({id:'import_'+Date.now().toString(36),module:workspaceKey,register:workspace.singular,filename,uploadedBy:(App.session && App.session.name) || 'System',date:new Date().toISOString(),mode,total:parsed.length,created,updated,rejected:validation.errors.length+rejectedByMode,duplicates:duplicateCount,status:'Completed'});
        await DB.set('secretarial:bulkImportHistory',history.slice(0,200));
        if(typeof logAction==='function') await logAction('Imported '+(created+updated)+' '+workspace.singular.toLowerCase()+' record(s)');
        closeModal();
        if(onComplete) onComplete();
      }catch(error){
        await DB.set(workspace.storageKey,snapshot);
        const history = await DB.get('secretarial:bulkImportHistory',[]);
        history.unshift({id:'import_'+Date.now().toString(36),module:workspaceKey,register:workspace.singular,filename,uploadedBy:(App.session && App.session.name) || 'System',date:new Date().toISOString(),mode,total:parsed.length,created,updated,rejected:validation.errors.length,repeats:duplicateCount,status:'Rolled back',error:String(error.message || error)});
        await DB.set('secretarial:bulkImportHistory',history.slice(0,200));
        alert('Import failed and no records were changed: '+String(error.message || error));
      }
    };
  }

  return {schema,downloadTemplate,exportWorkspace,open};
})();
