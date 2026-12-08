(() => {
  const target=new URL('guide.html',location.href);
  target.search=location.search;
  target.hash=location.hash==='#growth'?'#combat':location.hash;
  location.replace(target.href);
})();
