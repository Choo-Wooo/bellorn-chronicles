(() => {
  const buttons=document.querySelectorAll('.mount-picks button');
  for(const button of buttons)button.addEventListener('click',()=>{
    const name=button.lastChild.textContent.trim();
    document.querySelector('#mount-name').textContent=name;
    document.querySelector('#mount-trait').textContent=button.dataset.trait;
    const image=document.querySelector('#mount-photo');image.src=button.dataset.photo;image.alt=name+' 실제 비행';
    for(const choice of buttons)choice.setAttribute('aria-pressed',String(choice===button));
  });
})();