(function(){var el=document.getElementById('last-update-date');if(!el)return;var d=null;var lm=document.lastModified;if(lm){var p=new Date(lm);if(!isNaN(p))d=p;}if(!d){var f=el.getAttribute('data-last-update');if(f){var q=new Date(f+'T00:00:00');if(!isNaN(q))d=q;}}if(!d)return;var lang=document.documentElement.lang||'fr';try{el.textContent=d.toLocaleDateString(lang==='en'?'en-CA':'fr-CA',{day:'numeric',month:'long',year:'numeric'});}catch(e){el.textContent=d.toISOString().slice(0,10);}})();
window.FamePin&&FamePin.init({app:"bunkers-os-zeta"});
!function(){"use strict";
/* R34 — tiroir Écosystème (#fame-nav-panel partagé) + navigation par sections de l'accueil (défilement, les sections sont toutes visibles). */
var btn=document.getElementById("fame-nav-btn"),panel=document.getElementById("fame-nav-panel"),overlay=document.getElementById("fame-nav-overlay"),closeBtn=document.getElementById("fame-nav-close"),listBox=document.getElementById("fame-nav-list");
function closePanel(){if(panel){panel.classList.remove("open")}if(overlay){overlay.classList.remove("open")}if(btn){btn.setAttribute("aria-expanded","false")}}
function labelFor(sec){var h=sec.querySelector("h2,h3");return h?h.textContent.replace(/\s+/g," ").trim():"Section"}
function buildList(){
  if(!listBox){return}
  listBox.replaceChildren();
  var sections=Array.prototype.slice.call(document.querySelectorAll("#view [data-nav-section]"));
  var ul=document.createElement("ul");ul.className="fame-nav-list";
  sections.forEach(function(sec){
    var key=sec.getAttribute("data-nav-section");
    var li=document.createElement("li"),b=document.createElement("button");b.type="button";
    b.textContent=labelFor(sec);b.setAttribute("data-nav-target",key);
    b.addEventListener("click",function(){closePanel();requestAnimationFrame(function(){sec.scrollIntoView({behavior:"smooth",block:"start"})})});
    li.appendChild(b);ul.appendChild(li);
  });
  listBox.appendChild(ul);
}
function ensureHomeSections(){
  if(document.querySelectorAll("#view [data-nav-section]").length){return}
  var home=document.getElementById("btn-home");
  if(home){home.click()}
  if(!document.querySelectorAll("#view [data-nav-section]").length&&window.newTab){window.newTab()}
}
if(btn&&panel&&overlay){
  btn.addEventListener("click",function(){
    if(panel.classList.contains("open")){closePanel()}
    else{ensureHomeSections();buildList();panel.classList.add("open");overlay.classList.add("open");btn.setAttribute("aria-expanded","true")}
  });
  if(closeBtn){closeBtn.addEventListener("click",closePanel)}
  overlay.addEventListener("click",closePanel);
}
}();