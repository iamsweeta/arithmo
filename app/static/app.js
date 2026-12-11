'use strict';
const root=document.querySelector('#app'), logout=document.querySelector('#logout');
let profile=null, mode='train', op='mix', question=null, busy=false, screen=0, timer=null;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mascot='<img src="/static/mascot.svg" alt="Лис Пикс">';
const bars=(n,total=5)=>Array.from({length:total},(_,i)=>`<i class="${i<n?'on':''}"></i>`).join('');
const verification=new URLSearchParams(location.search).get('verify');
if(verification)history.replaceState(null,'','/');
let banner=verification==='ok'?'Почта подтверждена! Теперь можно заниматься.':verification==='invalid'?'Ссылка недействительна или устарела. Запроси новое письмо.':'';
async function api(path, data){
  const r=await fetch('/api/'+path,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  let body;try{body=await r.json()}catch{throw Error('Сервер пока недоступен. Попробуй ещё раз.')}
  if(!r.ok){const e=Error(typeof body.detail==='string'?body.detail:'Проверь введённые данные');e.status=r.status;throw e;}return body;
}
function stopTimer(){if(timer!==null){clearInterval(timer);timer=null;}}
function show(html){stopTimer();screen++;root.innerHTML=html;return screen;}
function notice(){const b=banner;banner='';return b?`<div class="notice" role="status">${esc(b)}</div>`:'';}
function auth(register=false){profile=null;logout.classList.add('hidden');show('');root.append(document.querySelector('#auth-template').content.cloneNode(true));const card=root.querySelector('.auth-card');card.insertAdjacentHTML('afterbegin',notice());
 const f=root.querySelector('#auth-form'), error=root.querySelector('#auth-error');
 function tabs(isRegister){register=isRegister;root.querySelector('#name-wrap').classList.toggle('hidden',!register);f.elements.namedItem('name').required=register;f.password.minLength=register?8:0;f.password.autocomplete=register?'new-password':'current-password';root.querySelector('#login-tab').classList.toggle('active',!register);root.querySelector('#register-tab').classList.toggle('active',register);root.querySelector('#auth-title').textContent=register?'Знакомимся?':'Рады видеть!';root.querySelector('#auth-description').textContent=register?'Создай аккаунт, подтверди почту и начни с диагностики.':'Войди, чтобы продолжить тренировку.';root.querySelector('#auth-submit').textContent=register?'Создать аккаунт →':'Войти →';error.classList.add('hidden');}
 root.querySelector('#login-tab').onclick=()=>tabs(false);root.querySelector('#register-tab').onclick=()=>tabs(true);tabs(register);
 f.onsubmit=async e=>{e.preventDefault();const button=root.querySelector('#auth-submit');button.disabled=true;error.classList.add('hidden');try{const data={email:f.email.value,password:f.password.value};if(register)data.name=f.elements.namedItem('name').value;const res=await api(register?'register':'login',data);profile=res.profile;if(res.email_sent===false)banner='Аккаунт создан, но письмо пока не отправилось. Запроси его повторно.';dashboard();}catch(e){error.textContent=e.message;error.classList.remove('hidden');}finally{button.disabled=false;}};
}
function dashboard(){logout.classList.remove('hidden');if(profile.verification_required){show(`<section class="panel center">${mascot}<h2>Проверь почту</h2><p>Мы отправляем ссылку на ${esc(profile.email)}. Открой её, затем вернись сюда.</p>${notice()}<p id="status" role="status"></p><button class="primary" id="refresh">Я подтвердил(а) почту</button><button class="ghost" id="resend">Отправить ещё раз</button></section>`);document.querySelector('#refresh').onclick=async()=>{try{profile=await api('me');if(profile.verification_required)document.querySelector('#status').textContent='Подтверждение пока не получено.';else dashboard();}catch(e){document.querySelector('#status').textContent=e.message;}};document.querySelector('#resend').onclick=async e=>{e.target.disabled=true;try{await api('resend',{});document.querySelector('#status').textContent='Письмо отправлено.';}catch(err){document.querySelector('#status').textContent=err.message;}finally{e.target.disabled=false;}};return;}
 const done=profile.diagnostic_done;const skills=profile.skills.map(s=>`<article class="panel skill"><div class="skill-symbol">${esc(s.symbol)}</div><h3>${esc(s.name)}</h3><div class="levels" aria-label="Уровень ${done?s.level:'не определён'} из 5">${bars(done?s.level:0)}</div><p>${done?`Ур. ${s.level} · ${esc(s.level_name)}`:'Уровень не определён'}</p><p>${done?`${s.correct} из ${s.attempts} верно`:'После диагностики'}</p><button class="secondary" data-op="${s.op}" ${done?'':'disabled'}>Тренировать →</button></article>`).join('');
 const view=show(`${notice()}<section class="hero"><div><span class="eyebrow">${done?'ТВОЙ ЛИЧНЫЙ ТРЕНАЖЁР':'ПЕРВЫЙ ШАГ'}</span><h1>Привет, ${esc(profile.name)}!</h1><p>${done?'Пикс готов к новым задачам. Выбирай действие или тренируй всё сразу.':'Реши 12 примеров, чтобы Пикс подобрал задания именно для тебя. На каждый пример есть время. Ошибаться можно.'}</p><button class="primary" id="start">${done?'Смешанная тренировка':profile.diagnostic_count?'Продолжить диагностику':'Определить мой уровень'} →</button></div>${mascot}</section><section class="stats"><article class="panel stat"><span>Средний уровень</span><strong>${done?profile.level+' / 5':'—'}</strong></article><article class="panel stat"><span>Решено примеров</span><strong>${profile.attempts}</strong></article><article class="panel stat"><span>Точность</span><strong>${done&&profile.accuracy!==null?profile.accuracy+'%':'—'}</strong></article></section><div class="section-title"><h2>Твои навыки</h2><span class="small">4 действия · 5 уровней</span></div><section class="skill-grid">${skills}</section>${done?'<section class="panel history"><div class="section-title"><h2>Последние ответы</h2></div><div id="history">Загрузка…</div></section>':''}`);
 document.querySelector('#start').onclick=()=>start(done?'train':'diagnostic','mix');root.querySelectorAll('[data-op]').forEach(b=>b.onclick=()=>start('train',b.dataset.op));
 if(done)api('history').then(rows=>{if(screen!==view)return;document.querySelector('#history').innerHTML=rows.length?rows.slice(0,12).map(r=>`<div class="history-row"><strong>${esc(r.expression)} = ${r.timed_out?'—':esc(r.answer)}</strong><small>${r.timed_out?'Время вышло · ':''}${r.correct?'Верно':`Ответ: ${esc(r.expected)}`} · ${r.mode==='diagnostic'?'Диагностика':'Тренировка'}</small><strong class="${r.correct?'ok':'wrong-text'}">${r.correct?'✓':'×'}</strong></div>`).join(''):'Пока нет ответов.';}).catch(e=>{if(screen===view)document.querySelector('#history').textContent=e.message;});
}
async function start(m,o){if(busy)return;mode=m;op=o;await next();}
async function next(){if(busy)return;busy=true;const view=show('<div class="loading">Пикс подбирает пример…</div>');try{const q=await api('next',{mode,op});if(screen!==view)return;if(q.finished){profile=q.profile;dashboard();return;}question=q;renderQuestion();}catch(e){if(screen!==view)return;if(e.status===401){auth();return;}show(`<section class="panel center"><h2>Не удалось загрузить пример</h2><p>${esc(e.message)}</p><button class="primary" id="retry">Повторить</button><button class="ghost" id="back">На главную</button></section>`);document.querySelector('#retry').onclick=next;document.querySelector('#back').onclick=dashboard;}finally{busy=false;}}
function renderQuestion(){
 const q=question,d=q.mode==='diagnostic';
 const view=show(`<section class="practice"><div class="practice-head"><button class="ghost" id="back">← Главная</button><span>${d?`Диагностика · ${q.diagnostic_count+1} из ${q.diagnostic_total}`:`Тренировка · Уровень ${q.level}`}</span></div>${d?`<div class="progress" aria-label="Прогресс диагностики">${bars(q.diagnostic_count,q.diagnostic_total)}</div>`:''}<article class="panel question"><div class="timer-wrap"><span>Осталось времени</span><strong id="timer-value" aria-label="Оставшееся время"></strong><progress id="timer-bar" max="${q.time_limit}" value="${q.remaining_seconds}"></progress></div>${mascot}<p>${d?'Реши пример самостоятельно':'Считаем вместе!'}</p><h1>${esc(q.expression)} = ?</h1><form id="answer-form"><label for="answer">Твой ответ</label><input id="answer" type="text" inputmode="numeric" autocomplete="off" required maxlength="8" placeholder="0"><button class="primary" id="answer-button">${d?'Далее':'Проверить'} →</button></form><div id="feedback" role="status"></div></article></section>`);
 const f=document.querySelector('#answer-form'), inp=document.querySelector('#answer'), button=document.querySelector('#answer-button'), feedback=document.querySelector('#feedback');
 const end=performance.now()+q.remaining_seconds*1000;
 let submitted=false, expired=false;
 document.querySelector('#back').onclick=()=>{if(!busy)dashboard();};
 async function submit(value){
  if(busy||submitted||screen!==view)return;
  busy=true;button.disabled=true;
  try{
   const r=await api('answer',{id:q.id,answer:value});
   if(screen!==view)return;
   submitted=true;stopTimer();profile=r.profile;inp.disabled=true;button.classList.add('hidden');
   if(d&&!r.timed_out){if(r.finished){result();return;}busy=false;await next();return;}
   const message=r.timed_out?(d?'Время вышло. Переходим дальше.':'Время вышло. Правильный ответ: '+esc(r.expected)):(r.correct?'Отлично! Правильный ответ.':'Ничего страшного! Правильный ответ: '+esc(r.expected));
   feedback.innerHTML=`<div class="feedback ${r.correct?'':'wrong'}">${message}${!d&&r.level_after!==r.level_before?`<p>${r.level_after>r.level_before?'Новый уровень!':'Немного повторим базу.'} Уровень ${r.level_after}.</p>`:''}</div><button class="primary" id="next-button">${r.finished?'Посмотреть результат':'Следующий пример'} →</button>`;
   document.querySelector('#next-button').onclick=r.finished?result:next;document.querySelector('#next-button').focus();
  }catch(err){
   if(screen!==view)return;
   if(err.status===409||err.status===404){try{profile=await api('me');}catch{}busy=false;await next();return;}
   feedback.textContent=err.message;
   if(expired){feedback.insertAdjacentHTML('beforeend',' <button class="secondary" id="retry-timeout">Повторить отправку</button>');document.querySelector('#retry-timeout').onclick=()=>submit(null);}else button.disabled=false;
  }finally{busy=false;}
 }
 function tick(){
  if(screen!==view||submitted){stopTimer();return;}
  const left=Math.max(0,Math.ceil((end-performance.now())/1000));
  document.querySelector('#timer-value').textContent=String(Math.floor(left/60)).padStart(2,'0')+':'+String(left%60).padStart(2,'0');
  const bar=document.querySelector('#timer-bar');bar.value=left;bar.classList.toggle('urgent',left<=5);
  if(left===0&&!busy&&!expired){expired=true;stopTimer();inp.disabled=true;button.disabled=true;feedback.textContent='Время вышло…';submit(null);}
 }
 f.onsubmit=e=>{e.preventDefault();if(busy||expired||submitted)return;if(performance.now()>=end){tick();return;}const value=inp.value.trim();if(!/^-?\d+$/.test(value)||Math.abs(Number(value))>1000000){feedback.textContent='Введи целое число.';return;}submit(Number(value));};
 inp.focus();timer=setInterval(tick,150);tick();
}
function result(){show(`<section class="panel center">${mascot}<span class="eyebrow">ДИАГНОСТИКА ЗАВЕРШЕНА</span><h2>У тебя получилось!</h2><p>Твой стартовый средний уровень: <strong>${profile.level} из 5</strong>. Теперь каждое действие будет подстраиваться под твои ответы.</p><p>Верных ответов: ${profile.correct} из ${profile.attempts}.</p><button class="primary" id="continue">Посмотреть мои навыки →</button></section>`);document.querySelector('#continue').onclick=dashboard;}
logout.onclick=async()=>{if(busy)return;try{await api('logout',{});busy=false;auth();}catch(e){alert(e.message);}};
(async()=>{try{profile=await api('me');dashboard();}catch(e){if(e.status===401)auth();else{show(`<section class="panel center"><h2>Не удалось подключиться</h2><p>${esc(e.message)}</p><button class="primary" id="reload">Повторить</button></section>`);document.querySelector('#reload').onclick=()=>location.reload();}}})();
