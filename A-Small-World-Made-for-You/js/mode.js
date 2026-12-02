(function(){var m=null;try{var q=location.search.toLowerCase();if(/[?&]mode=phone/.test(q))m="phone";else if(/[?&]mode=pc/.test(q))m="pc";else m=localStorage.getItem("gameMode");}catch(e){}
if(m!=="phone"&&m!=="pc")m=(window.matchMedia&&matchMedia("(pointer: coarse)").matches)?"phone":"pc";
window.__PHONE=(m==="phone");document.documentElement.classList.add(m==="phone"?"m-phone":"m-pc");
document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("[data-mode]");if(!a)return;var v=a.getAttribute("data-mode");try{localStorage.setItem("gameMode",v);}catch(x){}location.href=location.pathname+"?mode="+v;});})();
