import type {EquipmentState} from '../types/database';

// Libre = verde, Instalado = amarillo, Quemado = rojo, En viaje = azul
export const ESTADOS: Record<EquipmentState,{label:string; cls:'ok'|'warn'|'bad'|'transit'}> = {
  disponible: {label:'Libre', cls:'ok'},
  instalado: {label:'Instalado', cls:'warn'},
  fallado: {label:'Quemado', cls:'bad'},
  en_transito: {label:'En viaje', cls:'transit'},
};
