// Muchas etiquetas traen la MAC sin separadores (AABBCCDDEEFF): la dejamos como AA:BB:CC:DD:EE:FF.
export function normalizeMac(raw:string):string{
  const t = raw.trim();
  const hex = t.replace(/[^0-9a-fA-F]/g,'');
  if(hex.length===12 && /^[0-9a-fA-F:\-.\s]+$/.test(t)) return hex.toUpperCase().match(/.{2}/g)!.join(':');
  return t;
}
