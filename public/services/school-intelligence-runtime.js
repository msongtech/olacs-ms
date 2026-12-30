/* Plan-aware provider boundary. The local engine remains the default and fallback. */
window.SchoolIntelligenceRuntime = Object.freeze({
  async analyze(snapshot,savedConfig){
    const config=SchoolIntelligenceAnalytics.normalizeConfig(savedConfig);
    const result=SchoolIntelligenceAnalytics.analyze(snapshot,config);
    const functionsEnabled=!!(window.APP_FEATURE_FLAGS && window.APP_FEATURE_FLAGS.cloudFunctions===true && window.FB && window.FB.functions);
    const adapter=window.SchoolIntelligenceCloudProvider;
    const cloudReady=config.selectedPlan==='blaze' && config.cloud.prepared && functionsEnabled && adapter && typeof adapter.analyzeAggregates==='function';
    result.runtime={
      selectedPlan:config.selectedPlan,
      activeProvider:'local',
      cloudEligible:config.selectedPlan==='blaze',
      cloudReady:!!cloudReady,
      cloudUsed:false,
      message:config.selectedPlan==='spark'
        ? 'Spark mode: all analysis runs locally.'
        : cloudReady
          ? 'Blaze mode is configured; cloud enhancement is available but local analysis remains authoritative.'
          : 'Blaze is selected, but no active School Intelligence cloud adapter is configured; analysis continues locally.'
    };
    if(!cloudReady) return result;

    // Keep any future optional request aggregate-only. The local report never sends
    // pupil names, admission numbers, or raw records to the provider boundary.
    const aggregate={
      termSeries:result.termSeries,
      byClass:result.byClass.map(row=>({ck:row.ck,count:row.count,avg:row.avg,passRate:row.passRate,attRate:row.attRate})),
      subjectTrends:result.subjectTrends,
      finance:{feeCollectionRate:result.finance.feeCollectionRate,feeOutstanding:result.finance.feeOutstanding,otherIncome:result.finance.otherIncome,expenditure:result.finance.expenditure},
      health:result.health,
      configVersion:config.version
    };
    try{
      const enhancement=await adapter.analyzeAggregates(aggregate,{functionName:config.cloud.functionName});
      if(enhancement && typeof enhancement==='object'){
        result.cloudEnhancement=enhancement;
        result.runtime.cloudUsed=true;
        result.runtime.activeProvider='local + cloud enhancement';
      }
    }catch(error){
      result.runtime.message='Cloud enhancement was unavailable; the local report is still complete.';
    }
    return result;
  }
});
