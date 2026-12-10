// Cek key yang berkaitan dengan guard / defense / lock di localStorage
Object.keys(localStorage)
  .filter((k) => /guard|defense|escalate|lock|rate/i.test(k))
  .forEach((k) => console.log(k, localStorage.getItem(k)));
