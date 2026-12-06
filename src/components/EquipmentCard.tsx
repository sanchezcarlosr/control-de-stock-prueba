import type {EquipmentRow} from '../types/database';
import {ESTADOS} from '../lib/estado';

export default function EquipmentCard({eq,showDeposit,onClick}:{eq:EquipmentRow; showDeposit?:boolean; onClick?:()=>void}){
  const st = ESTADOS[eq.estado];
  return <article className={`stock-card eq-card ${st.cls}`} role="button" tabIndex={0} onClick={onClick} onKeyDown={e=>{if(e.key==='Enter')onClick?.()}}>
    <div>
      <b>{eq.productos?.nombre||'Producto'}</b>
      {showDeposit&&<small>{eq.depositos?.nombre||'Depósito sin nombre'}</small>}
      <small>Serie: {eq.numero_serie}{eq.direccion_mac?` · ${eq.direccion_mac}`:''}</small>
    </div>
    <span className={`badge ${st.cls}`}>{st.label}</span>
  </article>;
}
