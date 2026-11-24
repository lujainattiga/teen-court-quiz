/*
 * Client interface for a secure server-side AI integration.
 * It makes network requests only with coordinator/privacy approval, or during
 * explicitly enabled private localhost testing.
 * The server endpoint must validate, minimize, and avoid storing student inputs.
 */
(function(){
  function clean(value,limit){return String(value||'').replace(/[<>]/g,'').trim().slice(0,limit)}
  function isLocalhost(){return ['localhost','127.0.0.1','[::1]'].includes(window.location.hostname)}
  async function getPersonalizedMatch(input){
    const config=window.TEEN_COURT_CONFIG||{},ai=config.aiIntegration||{};
    const fallback=input.demoResult;
    const approvedUse=ai.enabled&&ai.privacyApproved;
    const localTestUse=ai.localTestEnabled===true&&isLocalhost();
    if(!ai.endpoint||(!approvedUse&&!localTestUse))return fallback;
    const body={answers:Array.isArray(input.answers)?input.answers.slice(0,10):[],scenario:clean(input.scenario,500),courtroomResponse:clean(input.courtroomResponse,500),otherInterest:clean(input.otherInterest,200)};
    try{
      const response=await fetch(ai.endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      if(!response.ok)throw new Error('AI request failed');
      const result=await response.json();
      if(!result||!['Youth Attorney','Youth Juror','Explore Both'].includes(result.name)||typeof result.heading!=='string'||typeof result.copy!=='string')throw new Error('Invalid AI response');
      return {name:result.name,heading:clean(result.heading,100),copy:clean(result.copy,300),source:localTestUse?'local-ai-test':'ai'};
    }catch(error){
      if(localTestUse)throw new Error('Local AI matcher unavailable.');
      return fallback;
    }
  }
  window.TeenCourtAI={getPersonalizedMatch};
})();
