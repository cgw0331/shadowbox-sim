'use strict';
// The original seven cuts are shared with the basic card. The fine stencils
// and all control points are measured on the 1024 x 1536 illustration.
const LessonPattern=(()=>{
 const extra=[
 {"id":"earL","name":"왼쪽 귀","en":"Left ear","d":"M273 513 Q265 508 271 508 Q264 500 264 489 L275 503 Q265 478 275 453 L276 468 Q285 421 309 385 L303 403 Q329 336 367 288 L370 292 L376 281 L382 289 L384 284 Q405 305 430 350 L424 332 Q460 390 467 435 L456 449 Q405 439 363 456 Q318 464 287 503 Z","x":260,"y":277,"w":211,"h":240,"bends":[[350,399,4.7,0.68],[374,324,2.1,0.27],[302,461,1.9,-0.15]],"ink":"#873e20","gap":0.2,"resin":0},
 {"id":"earR","name":"오른쪽 귀","en":"Right ear","d":"M525 475 Q543 443 592 422 Q656 384 716 374 Q738 369 749 375 L747 381 L752 381 L751 403 L754 398 L751 412 L754 407 Q752 491 715 572 L718 558 Q706 592 689 614 L705 604 Q684 631 651 648 L677 645 Q663 657 638 663 L652 665 Q635 672 618 669 Q592 644 578 607 Q567 557 543 527 Q529 503 525 475 Z","x":521,"y":367,"w":237,"h":307,"bends":[[644,505,6.1,0.86],[692,439,3.7,0.48],[732,397,1.5,-0.14],[616,598,2.7,0.22]],"ink":"#8b3c20","gap":0.2,"resin":0},
 {"id":"face","name":"여우 얼굴","en":"Fox face","d":"M271 515 Q299 478 349 457 Q385 441 424 447 Q414 438 414 426 Q428 440 449 441 L443 427 Q470 435 495 457 Q485 432 506 414 Q502 436 514 459 Q511 443 525 434 Q517 452 528 474 Q547 490 556 519 Q575 539 602 538 Q595 547 578 548 Q593 560 613 579 Q599 578 588 574 Q608 593 614 615 L602 607 Q605 640 624 669 L636 681 L624 680 Q638 699 653 700 Q644 709 619 707 L631 711 L607 706 L619 719 L609 714 Q615 729 629 736 Q615 743 587 734 L600 742 L581 734 L590 756 Q572 747 546 747 L552 752 L522 747 L532 756 Q500 755 470 745 L480 753 Q451 747 434 739 L446 749 Q418 740 392 739 Q343 742 303 717 Q283 705 271 683 L270 695 Q248 669 241 648 L239 668 Q226 650 225 632 L222 644 Q218 635 225 618 L208 633 Q203 616 218 595 L203 613 Q205 599 228 585 Q208 588 191 593 Q198 574 219 562 L205 559 L236 553 Q214 543 213 530 Q220 539 251 531 L243 529 Q263 526 271 515 Z","x":187,"y":410,"w":470,"h":350,"bends":[[401,543,10.8,1.08],[273,579,4.6,0.44],[526,611,6.6,0.65],[360,678,6,0.27],[588,694,2.8,-0.18]],"ink":"#b86730","gap":0.4,"resin":0},
 {"id":"eyeFar","name":"왼쪽 눈","en":"Left eye","d":"M282 548 C278 536 298 508 315 500 C328 492 341 496 342 508 C343 520 336 534 328 544 Q319 542 311 542 Q304 542 300 550 Q285 559 282 548 Z","x":277,"y":491,"w":70,"h":68,"bends":[[309,523,1.67,0.31],[327,512,0.76,0.11]],"ink":"#482313","gap":0.1,"resin":1},
 {"id":"eye","name":"오른쪽 눈","en":"Right eye","d":"M406 589 C404 567 426 538 449 535 C481 531 504 566 491 603 Q489 607 494 610 L485 611 Q477 617 465 618 Q440 617 420 605 Q408 597 406 589 Z","x":401,"y":530,"w":98,"h":92,"bends":[[449,572,2.65,0.42],[435,549,1.2,0.1]],"ink":"#462215","gap":0.1,"resin":1},
 {"id":"muzzle","name":"두 볼과 주둥이","en":"Cheeks and muzzle","d":"M207 631 Q204 612 223 592 Q213 594 206 603 Q222 578 253 562 Q264 555 288 556 Q296 555 303 548 Q317 543 335 550 L350 549 L344 553 Q375 559 413 604 Q434 618 466 621 Q487 628 521 641 L501 638 Q533 647 552 665 L529 657 Q552 672 568 709 L549 695 Q559 712 563 740 Q536 731 507 728 L530 746 Q495 746 465 739 L479 747 Q451 745 425 734 L438 744 Q409 735 384 735 Q336 735 302 712 Q283 700 271 679 L270 693 Q248 668 241 646 L239 665 Q227 649 226 629 L222 640 Q220 630 226 617 L215 623 Z","x":202,"y":541,"w":370,"h":210,"bends":[[314,597,4.3,0.65],[255,587,3,0.35],[454,644,5.6,0.59],[385,683,4.3,0.22],[520,692,2.7,-0.1]],"ink":"#d69d72","gap":0.2,"resin":0},
 {"id":"nose","name":"코끝","en":"Nose","d":"M303 558 C298 549 305 541 316 544 C327 546 338 555 334 562 Q332 565 324 566 L313 568 Q307 568 303 558 Z","x":297,"y":539,"w":42,"h":33,"bends":[[318,555,1.06,0.3]],"ink":"#392017","gap":0.1,"resin":1},
 {"id":"scarfEnd","name":"스카프 오른쪽 자락","en":"Scarf tail","d":"M342 855 Q354 841 368 847 Q396 857 405 893 Q414 929 390 971 Q388 974 382 967 Q359 949 347 925 Q335 900 341 873 Z","x":335,"y":841,"w":77,"h":135,"bends":[[369,896,2.4,0.51],[384,941,1.65,0.25],[392,956,0.86,-0.1]],"ink":"#0b403e","gap":0.2,"resin":0},
 {"id":"pin","name":"별 브로치","en":"Star pin","d":"M345 799 Q348 795 351 799 L360 821 L383 826 Q388 827 384 831 L367 847 L369 871 Q369 876 365 874 L344 861 L319 872 Q314 874 315 869 L321 846 L307 828 Q304 824 309 823 L332 819 Z","x":301,"y":793,"w":89,"h":86,"bends":[[345,837,2.4,0.6],[347,811,0.77,0.14]],"ink":"#b56113","gap":0.3,"resin":1},
 {"id":"spark","name":"샛별","en":"Morning star","d":"M258 297 Q260 299 262 311 L267 323 Q277 326 289 332 Q285 335 266 340 L259 366 Q256 366 253 353 L249 340 Q240 337 227 332 Q234 328 249 323 L256 300 Q257 297 258 297 Z","x":223,"y":293,"w":70,"h":77,"bends":[[258,332,1.5,0.4]],"ink":"#d78012","gap":0.3,"resin":2},
 {"id":"tip","name":"꼬리 끝 흰 털","en":"White tail tip","d":"M695 725 Q718 695 745 667 L756 644 Q759 651 757 662 L761 653 L759 670 Q793 629 766 598 L779 608 Q757 581 728 602 Q732 586 753 572 L739 578 Q754 554 783 547 L758 553 Q802 534 842 543 L813 526 Q832 524 853 529 L846 524 Q870 527 889 544 L873 524 Q893 533 905 549 L900 540 Q932 558 957 611 L949 579 Q966 598 977 632 L976 614 Q986 639 993 681 L1004 651 L1005 684 L1009 679 L1000 738 L1011 723 Q1008 800 993 831 L1002 814 Q993 855 968 871 Q981 844 978 810 L962 838 Q970 813 964 781 L946 822 Q953 798 952 786 Q940 816 916 833 Q929 811 930 777 L911 796 Q923 780 921 752 Q912 775 901 782 L907 755 Q877 784 848 798 Q874 771 876 737 L861 753 Q863 745 862 743 Q840 754 803 766 Q828 744 838 695 Q824 719 786 728 L795 717 Q774 732 741 736 Q755 724 776 695 Q744 714 695 725 Z","x":691,"y":520,"w":324,"h":355,"bends":[[847,629,6.2,1.35],[931,694,5.5,1],[791,575,2.7,0.4],[975,777,2.4,0.3]],"ink":"#b88355","gap":0.4,"resin":0},
 {"id":"haunch","name":"둥근 뒷다리","en":"Hind leg","d":"M445 1148 Q454 1095 478 1044 Q496 1007 523 993 L515 1003 Q565 967 607 987 L588 981 Q639 990 667 1057 L676 1073 L668 1050 Q678 1083 675 1129 L670 1109 Q669 1145 659 1167 L661 1157 Q654 1177 644 1184 L645 1171 Q637 1198 598 1208 L602 1200 L579 1208 L586 1199 L566 1206 Q550 1174 514 1154 Q479 1131 445 1148 Z","x":441,"y":975,"w":239,"h":237,"bends":[[564,1074,6.8,1.5],[613,1124,4.4,0.6]],"ink":"#9c421f","gap":0.4,"resin":0},
 {"id":"chest","name":"가슴 털","en":"Chest tuft","d":"M248 853 Q282 866 318 842 L366 828 Q393 856 447 868 Q464 886 470 909 L453 889 Q469 915 463 936 L448 913 Q449 956 414 981 L423 961 Q406 997 392 1008 L396 992 Q378 1044 362 1113 Q359 1039 326 1012 L335 1033 Q308 1011 301 976 L300 992 Q281 979 278 952 L271 972 Q261 963 261 939 L251 953 L255 938 L241 963 Q231 944 234 914 L227 931 Q228 913 242 896 L225 902 Q245 888 248 853 Z","x":221,"y":824,"w":253,"h":293,"bends":[[351,961,5.8,1],[365,1022,2.7,0.35],[427,919,2.3,0.35]],"ink":"#cf8752","gap":0.3,"resin":0},
 {"id":"pawL","name":"왼쪽 앞발","en":"Left front paw","d":"M281 1199 C274 1178 286 1164 303 1157 C323 1152 343 1163 350 1176 Q341 1192 344 1211 Q329 1221 315 1214 Q291 1218 281 1199 Z","x":274,"y":1151,"w":80,"h":70,"bends":[[310,1183,2.1,0.45],[332,1187,1.3,0.18]],"ink":"#402017","gap":0.4,"resin":0},
 {"id":"pawR","name":"오른쪽 앞발","en":"Right front paw","d":"M344 1212 C336 1194 348 1172 369 1166 C388 1158 416 1164 427 1189 Q425 1214 405 1222 L389 1222 L371 1227 Q353 1225 344 1212 Z","x":337,"y":1158,"w":94,"h":73,"bends":[[383,1194,2.5,0.55],[362,1199,1.3,0.2],[410,1191,1.3,0.2]],"ink":"#402017","gap":0.4,"resin":0},
 {"id":"cap","name":"빨간 버섯 갓","en":"Red mushroom cap","d":"M0 1238 C12 1206 47 1154 99 1147 Q136 1141 178 1167 C218 1194 239 1224 213 1244 Q187 1263 128 1274 L128 1269 Q191 1256 206 1237 C220 1207 69 1212 17 1255 Q3 1268 38 1278 Q11 1276 0 1264 Z","x":0,"y":1141,"w":229,"h":141,"bends":[[108,1190,5.4,0.95],[49,1213,2.8,0.45],[166,1199,2.5,0.4]],"ink":"#8f2f16","gap":0.4,"resin":0},
 {"id":"daisy","name":"앞쪽 데이지","en":"Front daisy","d":"M863 1386 C856 1345 891 1344 890 1382 C915 1341 935 1368 912 1398 C951 1371 974 1405 926 1416 C974 1438 952 1462 910 1444 C941 1482 898 1501 878 1456 C874 1498 819 1505 836 1452 C791 1484 771 1456 819 1428 C761 1421 798 1388 839 1404 C793 1360 845 1356 863 1386 Z","x":785,"y":1350,"w":173,"h":144,"bends":[[872,1419,4.2,0.35],[838,1390,1.9,0.3],[908,1458,1.7,0.35],[816,1446,1.7,0.3],[930,1402,1.8,0.25]],"ink":"#b58a46","gap":0.5,"resin":0},
 {"id":"daisyHeart","name":"데이지 꽃심","en":"Daisy center","d":"M846 1425 C844 1412 858 1402 875 1402 C890 1398 902 1408 899 1420 C897 1433 883 1440 864 1440 C852 1441 844 1436 846 1425 Z","x":841,"y":1397,"w":63,"h":48,"bends":[[873,1421,1.6,0.4]],"ink":"#c16f07","gap":0.2,"resin":1}
 ];
 const broad={
  moon:{gap:.5,ink:'#C77716',bends:[[99,149,5.3,.75],[159,232,3,.45],[140,57,3.1,.4]]},
  star:{gap:.2,ink:'#AE681B',bends:[[666,134,1.3,.35]]},
  tail:{gap:.5,ink:'#843417',bends:[[801,827,13,1.9],[706,986,8.7,1.2],[906,913,6,.6],[967,722,3.8,-.24],[858,632,6.2,.75]]},
  fox:{gap:.6,ink:'#6E3520',bends:[[369,913,9.4,.95],[523,1015,7.2,.9],[355,686,8,.47],[291,1061,4.3,.48]]},
  scarf:{gap:.3,ink:'#143D38',bends:[[286,827,3.1,.61],[446,820,4.2,.79],[492,800,2.7,.4],[310,895,3,.62],[353,837,1.9,-.18]]},
  mushroom:{gap:.4,ink:'#7d3c29',bends:[[91,1279,3.8,.56],[194,1314,3.5,.56],[282,1379,2.5,.38]]},
  flowers:{gap:.3,ink:'#cf9361',bends:[[903,1253,5.7,.77],[734,1346,5.6,.73],[869,1424,4.5,.49]]}
 };
 const pattern=designs.fox.cuts.map(p=>({...p,...broad[p.id]})).concat(extra);
 for(const p of extra)English.add({[p.name]:p.en});
 const byId=new Map(pattern.map(p=>[p.id,p]));
 return 'moon star spark tail tip fox haunch chest pawL pawR earL earR face eyeFar eye muzzle nose scarf scarfEnd pin mushroom cap flowers daisy daisyHeart'.split(' ').map(id=>byId.get(id))
})();
const Lesson=(()=>{
 const steps=[
  ['달과 별빛','달과 별을 한 장씩 올리고 T로 테이프를 붙여요.','Moon and stars','Place the moon and stars one by one. Press T to tape each piece.','moon star spark','moon'],
  ['꼬리의 곡선','주황 꼬리를 놓고 흰 털을 겹쳐요. 옆에서 끝의 굴곡을 보세요.','Curve the tail','Layer the white tip over the tail. Rotate to see the curved edge.','tail tip','tail'],
  ['몸과 앞발','몸 위에 뒷다리와 가슴 털을 얹고 두 앞발을 맞춰요.','Body and paws','Add the haunch and chest over the body, then align both paws.','fox haunch chest pawL pawR','chest'],
  ['귀와 얼굴','두 귀를 먼저 얹고 얼굴을 올려요. B를 눌러 이마 높이를 바꿔 보세요.','Ears and face','Place both ears behind the face. Press B to shape the forehead.','earL earR face','face'],
  ['눈과 코끝','두 눈을 놓고 볼을 덧대요. 코끝에 레진으로 빛을 주세요.','Eyes and nose','Set the eyes and cheeks. Add a resin highlight on the nose.','eyeFar eye muzzle nose','muzzle'],
  ['스카프와 별','자락을 겹치고 접히는 곳에 별 브로치를 달아요.','Scarf and pin','Layer the loose end, then place the star pin over the fold.','scarf scarfEnd pin','pin'],
  ['숲 바닥','버섯 갓과 데이지 꽃심을 올리고 펼치기로 층을 살펴봐요.','Forest floor','Finish the mushroom cap and daisy center. Explode to inspect the layers.','mushroom cap flowers daisy daisyHeart','daisy']
 ];
 const stages=steps.map(([title,help,heading,instruction,ids,hero],i)=>{
  English.add({[title]:heading,[help]:instruction,[(i+1)+'　'+title]:(i+1)+' · '+heading});
  return {title,help,ids:ids.split(' '),hero}
 });
 const card=designs.foxshow={...designs.fox,id:'foxshow',title:'별밤의 여우 완성 예시',start:LessonPattern.map(p=>p.id),cuts:LessonPattern,hero:'face',pieceLimit:64};
 const lab={...card,id:'foxlab',title:'여우 조립 연습',start:[],hero:'base'};
 Object.defineProperty(designs,lab.id,{value:lab});
 const planes={pawL:'paws',pawR:'paws',earL:'ears',earR:'ears',eyeFar:'eyes',eye:'eyes'};
 function piece(p){
  const {id,name,ink}=p;
  const ops=p.bends.map(([x,y,radius,height])=>({
   mode:'bend',points:[[x-p.x,y-p.y]],radius:radius*15,height:height*15
  }));
  ops.push({mode:'edge',all:true,instant:true,sculpt:true,force:.18,radius:Math.max(3,Math.min(9,Math.round(Math.min(p.w,p.h)*.1))),points:[]});
  const l={id,part:id,name,x:0,y:0,hidden:false,gap:Math.round(p.gap*10)/10,bond:'black',
    edgeInk:ink,resin:p.resin||0,ops};
  // Leave the eye outline and dark iris readable when the card turns.
  const accent={eye:[440,551,10],eyeFar:[315,512,7],nose:[311,549,4]}[id];
  if(accent){
   const [x,y,radius]=accent;
   l.resin=0;l.glaze=[{kind:1,radius,points:[[x-p.x,y-p.y]]}]
  }
  if(planes[id])l.plane=planes[id];
  return l
 }
 function build(d,base){
  const parts=LessonPattern.map(piece);
  return d===lab?{layers:[base],tray:parts,selected:'base',trayPick:parts[0].id}:
   {layers:[base,...parts],tray:[],selected:card.hero}
 }
 return {card,lab,stages,piece,build}
})();
