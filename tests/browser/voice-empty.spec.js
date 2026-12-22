const {test,expect}=require('@playwright/test');

test('Settings: empty list is honest and late voices recover without a reload',async({page})=>{
  await page.addInitScript(()=>{
    const events=new EventTarget(), voices=[], calls=[];
    Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{
      getVoices:()=>voices, cancel(){}, speak(u){calls.push(u);},
      addEventListener:(...args)=>events.addEventListener(...args)
    }});
    Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:
      class {constructor(text){this.text=text;this.voice=null;}}
    });
    window.voiceFixture={events,voices,calls};
  });
  await page.goto('/unit1.html');
  const settings=page.getByRole('button',{name:'Open voice settings'});
  await settings.click();
  const picker=page.getByRole('combobox',{name:'English speaking voice'});
  await expect(picker).toBeEnabled();
  await expect(picker.locator('option:checked')).toHaveText('No voices listed');
  await expect(picker).toHaveAccessibleDescription(/device default.*继续学习/);
  await page.getByRole('button',{name:'Preview English voice'}).click();
  expect(await page.evaluate(()=>window.voiceFixture.calls.map(u=>[u.lang,u.voice]))).toEqual([['en-GB',null]]);
  await page.evaluate(()=>{
    const {events,calls}=window.voiceFixture;
    calls[0].onerror({error:'voice-unavailable'});
    events.dispatchEvent(new Event('voiceschanged'));
  });
  await expect(page.getByRole('status').filter({hasText:'Cannot play audio'})).toBeVisible();
  await expect(picker.locator('option:checked')).toHaveText('No voices listed');
  await page.evaluate(()=>{
    const {voices,events}=window.voiceFixture;
    voices.push({name:'Daniel',voiceURI:'test:daniel',lang:'en-GB',localService:true});
    events.dispatchEvent(new Event('voiceschanged'));
  });
  await expect(picker.locator('option:checked')).toHaveText('Daniel');
  await expect(page.locator('#wordquest-voice-help')).toBeHidden();
  await page.getByRole('button',{name:'Preview English voice'}).click();
  expect(await page.evaluate(()=>window.voiceFixture.calls.at(-1).voice.name)).toBe('Daniel');
  await page.getByRole('button',{name:'Done'}).click();
  await expect(settings).toBeFocused();
});
