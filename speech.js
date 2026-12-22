/* Word Quest browser-native English pronunciation (UK / US).
   Voices are provided by the browser/operating system; no remote TTS API. */
(function(){
  'use strict';
  const KEY='wordquest_speech_accent_v1'; // Independent from mission/progress storage.
  const SPEED_KEY='wordquest_speech_speed_v1'; // Same preference across all six units, per device/browser.
  const VOICE_KEY='wordquest_speech_voice_v1'; // Device-specific chosen UK/US voices.
  const supported=('speechSynthesis' in window)&&('SpeechSynthesisUtterance' in window);
  const LOCALES={'en-GB':'UK','en-US':'US'};
  let accent='en-GB'; // Preserve the prior UK-default behavior.
  try { const saved=localStorage.getItem(KEY); if(Object.hasOwn(LOCALES,saved)) accent=saved; } catch(_e){}
  // A natural 1.00× default avoids unnecessarily slow iOS playback.
  // The old v1.4.3 rates were 0.86× words / 0.94× sentences.
  let speed=1.0;
  try {
    const saved=localStorage.getItem(SPEED_KEY);
    if(saved!==null){
      const number=Number(saved);
      if(Number.isFinite(number)&&number>=0.8&&number<=1.2)
        speed=Math.round(number*20)/20;
    }
  } catch(_e){}
  // Keep a separate voice choice per accent. Never touch mission progress storage.
  let chosenVoices={};
  try {
    const saved=JSON.parse(localStorage.getItem(VOICE_KEY)||'{}');
    if(saved&&typeof saved==='object'&&!Array.isArray(saved)){
      for(const locale of Object.keys(LOCALES)){
        const voice=saved[locale];
        if(voice&&typeof voice.name==='string'&&voice.name.length<=300&&
           typeof voice.uri==='string'&&voice.uri.length<=500){
          chosenVoices[locale]={name:voice.name,uri:voice.uri};
        }
      }
    }
  }catch(_e){}
  let active=null, utterance=null, seq=0;

  function status(message){
    let el=document.getElementById('wordquest-speech-status');
    if(!el){
      el=document.createElement('div');
      el.id='wordquest-speech-status';
      el.className='speak-status';
      el.setAttribute('role','status');
      el.setAttribute('aria-live','polite');
      document.body.appendChild(el);
    }
    el.textContent=message;
  }
  function reset(){
    if(!active)return;
    active.classList.remove('speaking');
    active.setAttribute('aria-pressed','false');
    active.title=active.hasAttribute('data-speech-preview')?'Preview English voice':active.hasAttribute('data-speak-sentence')?'Listen to English':'Hear pronunciation';
    active=null;
  }
  function stop(){
    seq++;
    reset();
    utterance=null;
    if(supported)window.speechSynthesis.cancel();
  }
  function getVoices(){
    if(!supported)return [];
    try{return window.speechSynthesis.getVoices()||[];}catch(_e){return [];}
  }
  function matchingVoice(locale,voices){
    const matches=voices.filter(v=>String(v.lang||'').replace('_','-').toLowerCase()===locale.toLowerCase());
    // The first matching voice is the default shown in the selector.
    // A saved explicit voice selection takes precedence over this fallback.
    // On iOS, prefer voices confirmed usable on the target iPhone when present.
    // We do not remove other voices: availability and quality vary by iOS version.
    const ios=typeof navigator!=='undefined'&&/iPhone|iPad|iPod/.test(navigator.userAgent||'');
    if(ios){
      const preferred=locale==='en-GB'?'Daniel':'Samantha';
      const voice=matches.find(v=>{
        const name=String(v.name||'').trim().toLowerCase();
        const target=preferred.toLowerCase();
        return name===target||name.startsWith(target+' (')||name.startsWith(target+' -');
      });
      if(voice)return voice;
    }
    return matches[0]||null;
  }
  function voiceToken(voice){
    return JSON.stringify([String(voice.name||''),String(voice.voiceURI||'')]);
  }
  function availableVoices(locale,voices){
    return voices.filter(v=>String(v.lang||'').replace('_','-').toLowerCase()===locale.toLowerCase());
  }
  function savedVoice(locale,voices){
    const wanted=chosenVoices[locale];
    if(!wanted)return null;
    const matching=availableVoices(locale,voices);
    // A URI can vary across browsers and OS updates; use name as a safe fallback
    // only within the requested accent.
    return matching.find(v=>v.name===wanted.name&&String(v.voiceURI||'')===wanted.uri)||
           matching.find(v=>v.name===wanted.name)||null;
  }
  function selectedVoice(locale,voices){
    return savedVoice(locale,voices)||matchingVoice(locale,voices);
  }
  function refreshAvailability(){
    const voices=getVoices();
    const choices=availableVoices(accent,voices);
    const unavailable=supported&&voices.length>0&&choices.length===0;
    const wanted=chosenVoices[accent];
    const selected=wanted?savedVoice(accent,voices):null;
    const actual=selected||matchingVoice(accent,voices);
    document.querySelectorAll('.speech-accent-control').forEach(control=>{
      const select=control.querySelector('.speech-accent-select');
      if(select&&select.value!==accent)select.value=accent;
      const range=control.querySelector('.speech-speed-range');
      if(range&&Number(range.value)!==speed)range.value=speed.toFixed(2);
      const value=control.querySelector('.speech-speed-value');
      const display=speed.toFixed(2)+'×';
      if(value&&value.textContent!==display)value.textContent=display;
      const voiceSelect=control.querySelector('.speech-voice-select');
      if(voiceSelect){
        // Some browsers (notably Safari) populate voices after initial page load.
        // Rebuild only when locale or available voice list changes.
        const fingerprint=accent+'|'+(supported?voices.length:'unsupported')+'|'+
          JSON.stringify(choices.map(voiceToken));
        if(voiceSelect.dataset.voiceList!==fingerprint){
          const options=[];
          if(choices.length===0){
            const placeholder=document.createElement('option');
            placeholder.value='';
            placeholder.textContent=!supported?'Audio unavailable':
              voices.length?'No '+LOCALES[accent]+' voices':'No voices listed';
            options.push(placeholder);
          }else{
            for(const voice of choices){
              const option=document.createElement('option');
              option.value=voiceToken(voice);
              option.textContent=voice.name;
              option.title=voice.name;
              options.push(option);
            }
          }
          voiceSelect.replaceChildren(...options);
          voiceSelect.dataset.voiceList=fingerprint;
        }
        const value=actual?voiceToken(actual):'';
        if(voiceSelect.value!==value)voiceSelect.value=value;
        // Keep an empty voice list focusable: iOS may load voices after the first tap.
        voiceSelect.disabled=!supported;
      }
      const note=control.querySelector('.speech-accent-note');
      if(note){
        const missingSelected=Boolean(wanted)&&voices.length>0&&!selected;
        const message=!supported
          ?'Read without audio. / 当前浏览器不支持朗读，可继续阅读。'
          :!voices.length?'Try ▶ to hear the device default, or read without audio. / 可点 ▶ 尝试系统语音，也可以不听朗读继续学习。'
          :unavailable
          ?LOCALES[accent]+' voice not available; device may substitute.'
          :missingSelected?'Saved voice unavailable; using the first '+LOCALES[accent]+' voice.':'';
        note.hidden=!message;
        if(note.textContent!==message)note.textContent=message;
      }
      const trigger=control.closest('.speech-settings-host')?.querySelector('.speech-settings-trigger');
      if(trigger){
        const current=actual?.name||'Voice';
        const simplified=current.replace(/^Microsoft /,'').replace(/ - English \(.*\)$/,'')
          .replace(/^Google (UK|US) English /,'Google $1 ');
        const shortName=simplified.length>23?simplified.slice(0,22)+'…':simplified;
        const summary='🔊 '+LOCALES[accent]+' · '+shortName;
        if(trigger.textContent!==summary)trigger.textContent=summary;
        trigger.title='Voice settings: '+LOCALES[accent]+', '+current+', '+speed.toFixed(2)+'×';
      }
    });
  }
  function ensureControl(){
    const header=document.querySelector('#app .top, #root .navline');
    if(!header)return;
    if(header.querySelector('.speech-settings-host'))return;
    const host=document.createElement('div');
    host.className='speech-settings-host';
    const trigger=document.createElement('button');
    trigger.type='button';
    trigger.className='speech-settings-trigger';
    trigger.setAttribute('aria-expanded','false');
    trigger.setAttribute('aria-label','Open voice settings');
    trigger.textContent='🔊 Voice settings';
    host.appendChild(trigger);
    const control=document.createElement('div');
    control.className='speech-accent-control';
    control.hidden=true;
    control.setAttribute('role','group');
    control.setAttribute('aria-label','Voice settings');
    control.innerHTML='<label class="speech-accent-picker"><span class="speech-accent-icon" aria-hidden="true">🔊</span>'+
      '<span class="speech-accent-name">Accent</span>'+
      '<select class="speech-accent-select" aria-label="English pronunciation accent">'+
      '<option value="en-GB">🇬🇧 UK</option><option value="en-US">🇺🇸 US</option></select></label>'+
      '<label class="speech-voice-picker"><span class="speech-voice-label">Voice</span>'+
      '<select class="speech-voice-select" aria-label="English speaking voice" aria-describedby="wordquest-voice-help"></select></label>'+
      '<button type="button" class="speech-voice-preview" data-speech-preview'+
      ' title="Preview English voice" aria-label="Preview English voice">▶</button>'+
      '<label class="speech-speed-label" for="wordquest-speech-speed">Speed</label>'+
      '<input id="wordquest-speech-speed" class="speech-speed-range" type="range"'+
      ' min="0.8" max="1.2" step="0.05" value="1.0" aria-label="Speaking speed">'+
      '<output class="speech-speed-value" for="wordquest-speech-speed">1.00×</output>'+
      '<span class="speech-accent-note" id="wordquest-voice-help" hidden></span>'+
      '<button type="button" class="speech-settings-confirm">✓ Done</button>';
    host.appendChild(control);
    const nav=header.querySelector('.topnav, .tools');
    if(nav)nav.insertAdjacentElement('afterend',host);
    else header.appendChild(host);
    refreshAvailability();
  }
  function changeAccent(locale){
    if(!Object.hasOwn(LOCALES,locale))return;
    if(accent!==locale)stop();
    accent=locale;
    try{localStorage.setItem(KEY,accent);}catch(_e){}
    refreshAvailability();
    status('Pronunciation set to '+(locale==='en-GB'?'British':'American')+' English.');
  }
  function changeVoice(token){
    const voices=availableVoices(accent,getVoices());
    const voice=voices.find(v=>voiceToken(v)===token);
    if(!voice)return;
    chosenVoices[accent]={name:voice.name,uri:String(voice.voiceURI||'')};
    stop();
    try{localStorage.setItem(VOICE_KEY,JSON.stringify(chosenVoices));}catch(_e){}
    refreshAvailability();
    status('Voice set to '+voice.name+'.');
  }
  function changeSpeed(value){
    const requested=Number(value);
    if(!Number.isFinite(requested)||requested<0.8||requested>1.2)return;
    const nextSpeed=Math.round(requested*20)/20;
    if(speed!==nextSpeed)stop(); // New speed is applied to the next playback.
    speed=nextSpeed;
    try{localStorage.setItem(SPEED_KEY,speed.toFixed(2));}catch(_e){}
    refreshAvailability();
    status('Speaking speed set to '+speed.toFixed(2)+'×.');
  }
  function play(button){
    if(!supported){status('Speech unavailable. / 当前浏览器不支持语音朗读。');return;}
    if(active===button){stop();return;}
    const preview=button.hasAttribute('data-speech-preview');
    const sentence=button.hasAttribute('data-speak-sentence');
    const raw=preview?"Welcome to Word Quest. Let's discover new words together.":
      button.getAttribute(sentence?'data-speak-sentence':'data-speak-word')||'';
    if(!raw.trim())return;
    stop();
    const id=++seq;
    const readable=sentence
      ?raw.trim().replace(/_{2,}|…+/g,' blank ').replace(/\s+/g,' ')
      :raw.trim().replace(/\s*(?:\.\.\.|…)\s*/g,' something ').replace(/\s+/g,' ');
    const next=new SpeechSynthesisUtterance(readable);
    const matching=selectedVoice(accent,getVoices());
    if(matching)next.voice=matching;
    // The requested locale is explicit even when the browser has no listed matching voice.
    next.lang=accent;
    next.rate=speed;
    next.pitch=1;
    active=button;utterance=next;
    button.classList.add('speaking');
    button.setAttribute('aria-pressed','true');
    button.title='Stop playback';
    status((sentence?'Reading: ':'Playing: ')+raw+' ('+LOCALES[accent]+')');
    function finish(){if(id!==seq||utterance!==next)return;reset();utterance=null;}
    next.onend=finish;
    next.onerror=e=>{
      if(id!==seq)return;
      finish();
      if(e.error!=='canceled'&&e.error!=='interrupted')status('Cannot play audio. Check device English voices.');
    };
    try{window.speechSynthesis.speak(next);}catch(_e){finish();status('Speech playback unavailable.');}
  }

  function setOpen(host,open){
    const panel=host.querySelector('.speech-accent-control');
    const trigger=host.querySelector('.speech-settings-trigger');
    if(!panel||!trigger)return;
    panel.hidden=!open;
    trigger.setAttribute('aria-expanded',String(open));
    if(open)refreshAvailability();
    else trigger.focus?.();
  }
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('.speech-settings-trigger');
    if(trigger){
      const host=trigger.closest('.speech-settings-host');
      if(host)setOpen(host,host.querySelector('.speech-accent-control').hidden);
      return;
    }
    const done=event.target.closest('.speech-settings-confirm');
    if(done){
      const host=done.closest('.speech-settings-host');
      if(host)setOpen(host,false);
      status('Voice preferences saved.');
      return;
    }
    const button=event.target.closest('[data-speak-word],[data-speak-sentence],[data-speech-preview]');
    if(!button)return;
    event.preventDefault();
    play(button);
  });
  document.addEventListener('keydown',event=>{
    if(event.key!=='Escape')return;
    const host=event.target.closest?.('.speech-settings-host');
    if(host&&!host.querySelector('.speech-accent-control').hidden)setOpen(host,false);
  });
  document.addEventListener('change',event=>{
    if(event.target.matches('.speech-accent-select'))changeAccent(event.target.value);
    else if(event.target.matches('.speech-voice-select'))changeVoice(event.target.value);
  });
  document.addEventListener('focusin',event=>{
    if(event.target.matches('.speech-voice-select'))refreshAvailability();
  });
  document.addEventListener('input',event=>{
    if(event.target.matches('.speech-speed-range'))changeSpeed(event.target.value);
  });
  if(supported&&typeof window.speechSynthesis.addEventListener==='function'){
    window.speechSynthesis.addEventListener('voiceschanged',refreshAvailability);
  }
  function init(){
    ensureControl();
    const root=document.getElementById('app')||document.getElementById('root');
    if(root&&typeof MutationObserver!=='undefined'){
      new MutationObserver(ensureControl).observe(root,{childList:true,subtree:true});
    }
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
  window.addEventListener('pagehide',stop);
})();
