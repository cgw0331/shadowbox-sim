'use strict';
English.add({'도전과제':'Achievements','작품 기록':'Workshop record'});
const ScoreUI=(()=>{
 const en=()=>document.documentElement.lang==='en';
 const t=(ko,us)=>en()?us:ko;
 const titles=new WeakMap();
 const limits=[30,30,25,15],weights=[30,25,15,20,10];
 const medal=r=>'<div class="gradeSeal" aria-label="'+t('등급 ','Grade ')+r.grade+'"><b>'+r.grade+'</b></div>';
 const stars=n=>'<span class="gradeStars" role="img" aria-label="'+t('별 '+n+'개',n+' of 5 stars')+'">'+
  Array.from({length:5},(_,i)=>'<svg viewBox="0 0 24 24" aria-hidden="true" class="'+(i<n?'lit':'')+'"><path d="M12 1.7 15.1 8 22 9 17 14l1.2 7-6.2-3.3L5.8 21 7 14 2 9l6.9-1Z"/></svg>').join('')+'</span>';
 const name=a=>en()?a.en:a.ko;
 const chosen=r=>r.count?r.score:'–';
 const cap=(value,max)=>Math.max(0,Math.min(100,Math.round(value/max*100)));
 const bar=(value,max)=>'<span class="gradeLine" aria-hidden="true"><i style="width:'+cap(value,max)+'%"></i></span>';
 function headline(r,button=false){
  return '<div class="gradeHeadline">'+medal(r)+'<div class="gradeNumber"><span>'+t('완성도','Craft score')+'</span><strong>'+chosen(r)+'</strong><small> / 100</small></div>'+
   '<div class="gradeLevel"><span>'+t('제작 난이도','Difficulty')+'</span>'+stars(r.stars)+'</div>'+
   (button?'<button id="scoreDetails">'+t('채점표','Details')+'</button>':'<b class="gradeDiff">'+r.difficulty+' / 100</b>')+'</div>'
 }
 function note(r){
  if(!r.count)return t('카드 위에 조각을 올리면 채점할 수 있어요.','Place a cutout on the card to get a score.');
  if(r.sample)return t('기본 예시는 연습용이에요. 작품을 수정하고 완성하면 도전과제가 열려요.','This is a sample. Edit the artwork and finish it to earn achievements.');
  return ''
 }
 function breakdown(r){
  const section=(title,total,rows,values,maxima)=>'<section class="gradeChart"><h3>'+title+'<b>'+total+' / 100</b></h3>'+
   rows.map(([label,hint],i)=>'<div class="gradeRow"><div><strong>'+label+'</strong><b>'+values[i]+' / '+maxima[i]+'</b></div>'+bar(values[i],maxima[i])+'<small>'+hint+'</small></div>').join('')+'</section>';
  const q=[
   [t('입체 구성','Layering'),t('높이 차이를 주고 부분적으로 겹쳐 보세요.','Vary the heights and overlap some parts.')],
   [t('조립 완성도','Assembly'),t('아래에 받침이 있는지 확인하고 조각을 붙여 보세요.','Support cutouts from below and secure them with adhesive.')],
   [t('입체 표현','Shaping'),t('구부리기와 엠보싱으로 표면에 굴곡을 주세요.','Bend or emboss the paper to shape its surface.')],
   [t('마감 처리','Finishing'),t('옆면을 칠하거나 가장자리를 눌러 보세요.','Ink the sides or compress the cut edges.')]
  ];
  const achieved=[
   t('높이 '+r.levels+'단계에 조각을 겹쳐 배치했어요.',r.levels+' distinct heights with overlapping parts.'),
   t('조각마다 받침과 접착을 잘 갖췄어요.','The layers are supported and attached.'),
   t('조각에 충분한 곡면을 만들었어요.','The paper has well-defined curves.'),
   t('조각 가장자리를 꼼꼼하게 마감했어요.','The exposed edges have been finished.')
  ];
  q.forEach((item,i)=>{if(r.quality[i]===limits[i])item[1]=achieved[i]});
  const d=[
   [t('윤곽선 복잡도','Outline complexity'),t('방향이 자주 바뀌는 정교한 외곽선','Detailed contours with many turns')],
   [t('미세 재단','Fine cuts'),t('가느다란 부분과 작은 조각','Thin features and small shapes')],
   [t('내부 재단','Interior cuts'),t('프레임 안쪽처럼 뚫린 공간','Openings such as frame cutouts')],
   [t('조립 복잡도','Assembly complexity'),t('조각 수와 겹침, 연결된 부위','Pieces, overlaps and joints')],
   [t('입체 가공','Sculpting'),t('입체적으로 가공한 표면의 양','Amount of curved paper')]
  ];
  const stats=[
   [t('평가 조각','Cutouts'),r.count],[t('높이 단계','Heights'),r.levels],
   [t('재단 길이','Cut length'),'≈ '+r.cutCm+' cm'],[t('필요 용지','Sheets'),r.sheets?(r.estimate?'≈ ':'')+r.sheets:'–']
  ];
  return '<div class="gradeStats">'+stats.map(([k,v])=>'<div><small>'+k+'</small><b>'+v+'</b></div>').join('')+'</div>'+
   '<div class="gradeColumns">'+section(t('완성도','Craft score'),r.score,q,r.quality,limits)+section(t('제작 난이도','Difficulty'),r.difficulty,d,r.challenge,weights)+'</div>'+
   '<div class="gradeFoot">'+t('등급 기준은 S+ 95점, S 90점, A 80점, B 70점, C 50점 이상이에요. 난이도는 20점마다 별이 하나씩 늘어요.',
    'Grade thresholds are S+ 95, S 90, A 80, B 70 and C 50. Difficulty increases by one star every 20 points.')+'<br>'+
    t('카드에 보이는 조각을 기준으로 추정해요. 선반과 같은 자리에 겹친 복제본은 점수에서 제외해요. 재단선과 용지는 도면 기본 크기와 간격을 기준으로 해요.',
    'Scores use visible cutouts. Shelf items and stacked duplicates earn no extra points. Length and sheets use default plan settings.')+'</div>'
 }
 function goals(r,won,finished){
  const all=Achievements.awards,total=all.filter(Achievements.earned).length;
  const info=note(r)||(finished?t('수정한 뒤 다시 완성해도 새 목표만 기록돼요.','Only newly reached goals unlock when you finish again.'):
   t('현재 작품의 예상 기록이에요. 완성하기를 누르면 달성한 목표가 저장돼요.','This is a preview. Choose Finish to claim completed goals.'));
  const badge=(a)=>{
   const date=Achievements.earned(a),fresh=won.includes(a.id);
   const {n,max,extra,ready}=Achievements.progress(a,r);
   const status=fresh?t('새로 달성','New'):date?t('달성','Earned'):ready?t('달성 가능','Ready'):t('진행 중','In progress');
   const when=date?new Date(date).toLocaleDateString(en()?'en-US':'ko-KR',{year:'2-digit',month:'short',day:'numeric'}):'';
   const condition=extra?'':a.id==='economy'?(r.sheets?t('현재 '+r.sheets+'장',r.sheets+' sheets'):t('용지 계산 필요','Sheets unknown')):
    a.id==='minimal'?t('현재 '+r.count+'개',r.count+' cutouts'):a.id==='original'?t('내 그림 필요','Import artwork'):'★ '+r.stars;
   const value=date?when:(!extra?condition+' · ':'')+Math.min(n,max)+' / '+max;
   return '<li class="goalItem '+(fresh?'fresh ':'')+(date?'earned':ready?'ready':'')+'">'+
    '<div class="goalIcon">'+icon(a.symbol)+'</div><div class="goalCopy"><div class="goalTop"><strong>'+name(a)+'</strong>'+
    '<span>'+(date?icon('check'):'')+status+'</span></div><div class="goalRule">'+(en()?a.goalEn:a.goal)+'</div>'+
    '<div class="goalMeter">'+bar(date?max:n,max)+'<small>'+value+'</small></div></div></li>'
  };
  const ordered=all.slice().sort((a,b)=>Number(won.includes(b.id))-Number(won.includes(a.id)));
  return '<div class="goalTotal"><b>'+t('달성 ','Earned ')+total+' / '+all.length+'</b>'+bar(total,all.length)+'</div>'+
   '<div class="goalHint">'+info+'</div><ul class="goalList">'+ordered.map(badge).join('')+'</ul>'+
   '<div class="gradeFoot">'+(Achievements.temporary()?t('저장 공간을 쓸 수 없어 이 창에서만 기록돼요.','Storage is unavailable. Progress lasts for this tab only.'):
   t('달성 기록은 이 브라우저에 한 번씩 저장돼요. 점수가 내려가도 유지되며 .SB 파일로 옮겨지지 않아요.','Each goal is saved once in this browser. Lower scores keep your achievements. They stay separate from .SB files.'))+'</div>'
 }
 function book(r,record=null,details=false){
  const sub=!!record;
  const title=t('작품 기록','Workshop record');
  const body='<div id="scoreBook" data-no-i18n>'+headline(r)+
   '<div class="gradeTabs"><button id="tabGoals">'+icon('trophy')+t('도전과제','Achievements')+'</button>'+
   '<button id="tabScores">'+icon('layers')+t('채점표','Score breakdown')+'</button></div><div id="gradePane"></div></div>';
  let dlg;
  if(sub){
   dlg=document.createElement('dialog');dlg.id='gradeModal';dlg.setAttribute('aria-labelledby','gradeTitle');
   dlg.innerHTML='<div class="modalhead"><h2 id="gradeTitle">'+title+'</h2><button class="round" aria-label="'+t('닫기','Close')+'">'+icon('x')+'</button></div>'+body;
   document.body.appendChild(dlg);dlg.querySelector('button').onclick=()=>dlg.close();
   dlg.onclose=()=>dlg.remove();dlg.showModal()
  }else{show(title,body);dlg=modal}
  const tabGoals=byId('tabGoals'),tabScores=byId('tabScores');
  function display(scoring){
   tabGoals.setAttribute('aria-pressed',String(!scoring));tabScores.setAttribute('aria-pressed',String(scoring));
   byId('gradePane').innerHTML=scoring?breakdown(r):goals(r,record?.unlocked||[],sub);
   byId('gradePane').scrollTop=0;dlg.scrollTop=0
  }
  tabGoals.onclick=()=>display(false);tabScores.onclick=()=>display(true);display(details)
 }
 function init(){
  action('achievements',()=>{
   if(!current||gesture||loading||modal.open)return;
   try{book(Achievements.inspect())}catch(e){console.warn('Achievements',e);toast(t('지금은 채점표를 열 수 없어요.','Could not open the scorecard.'))}
  })
 }
 function setup(title){
  const viewer=modal.querySelector('.finishViewer');
  const top=document.createElement('div');top.className='gradeSummary';top.dataset.noI18n='';
  const below=document.createElement('div');below.className='gradeBelow';below.dataset.noI18n='';
  const back='<button id="editAgain">'+icon('pen')+t('더 수정하기','Keep editing')+'</button>';
  viewer.prepend(top);viewer.appendChild(below);
  if(titles.has(current))title.value=titles.get(current);
  let r;
  try{r=Achievements.inspect()}catch(e){
   console.warn('Scoring',e);top.textContent=t('채점에 실패했어요. 작품은 저장할 수 있어요.','Scoring failed. You can still save your artwork.');
   below.innerHTML=back;action('editAgain',hide);return null
  }
  top.innerHTML=headline(r,true);
  below.innerHTML='<div class="gradeStatus" role="status"></div><div class="gradeNav">'+back+
   '<button id="allGoals">'+icon('trophy')+'<span>'+t('도전과제','Achievements')+'</span></button></div>';
  const status=below.querySelector('.gradeStatus'),open=byId('allGoals'),details=byId('scoreDetails');
  status.textContent=note(r)||t('기록 확인 중…','Checking achievements…');
  action('editAgain',()=>{titles.set(current,title.value);hide()});
  const check=document.createElement('label');check.className='printGrade';check.dataset.noI18n='';
  check.innerHTML='<input id="includeGrade" type="checkbox">'+t('PNG · GIF에 점수와 난이도 표시','Include score and stars in PNG & GIF');
  title.parentElement.querySelector('.dialogActions').before(check);
  const toggle=byId('includeGrade');toggle.checked=!!r.count&&get('includeGrade',false);toggle.disabled=!r.count;
  toggle.onchange=()=>put('includeGrade',toggle.checked);
  const api={stats:r,print:()=>toggle.checked&&r.count?{stats:r,title:title.value.trim()||current.title,en:en()}:null};
  const result=Achievements.finish(r);
  const visit=async score=>{const rec=await result;if(open.isConnected&&modal.open&&!byId('gradeModal'))book(r,rec,score)};
  details.onclick=()=>visit(true);open.onclick=()=>visit(false);
  result.then(rec=>{
   if(!open.isConnected||!r.eligible)return;
   const change=r.score-rec.previous;
   const history=[t('이 도안 최고 ','Best for design ')+rec.best+t('점','')];
   if(rec.previous!=null)history.unshift(t('직전 대비 ','Since last ')+(change>0?'+':'')+change+t('점',''));
   if(rec.unlocked.length){
    const first=Achievements.awards.find(a=>rec.unlocked.includes(a.id));
    const other=rec.unlocked.length-1;
    open.classList.add('celebrate');
    open.querySelector('span').textContent=t('새 도전과제 '+rec.unlocked.length+'개',rec.unlocked.length+' new achievement'+(other?'s':''));
    history.push(t('','Earned ')+name(first)+(other?t(' 외 '+other+'개',' +'+other):'')+t(' 달성',''))
   }
   if(Achievements.temporary())history.push(t('이 창에서만 기록','Session only'));
   status.textContent=history.join('   ·   ')
  });
  return api
 }
 return {init,setup}
})();
