export type Perfil = {id:string; nombre:string; rol:'admin'|'operario'; activo:boolean};
export type Deposit = {id:number; nombre:string; provincia:string; direccion:string|null};
export type Category = {id:number; nombre:string};
export type Product = {id:number; id_categoria:number|null; nombre:string; marca:string|null; modelo:string|null; es_serializado:boolean; unidad_medida:string; creado_en:string};
export type Equipment = {id:number; id_producto:number; id_deposito_actual:number; numero_serie:string; direccion_mac:string|null; estado:'disponible'|'en_transito'|'instalado'|'fallado'};
export type EquipmentState = Equipment['estado'];
export type EquipmentRow = Equipment & {productos?:Product; depositos?:Deposit};
export type Consumable = {id:number; id_producto:number; id_deposito:number; cantidad_actual:number};
export type MovementType = 'ingreso'|'traslado'|'egreso';
export type ConsumableRow = Consumable & {productos?:Product; depositos?:Deposit};
export type Movement = {
  id:number; tipo_movimiento:MovementType; fecha_hora:string; observaciones:string|null;
  id_deposito_origen:number|null; id_deposito_destino:number|null;
  estado:'completado'|'en_viaje'|'recibido'; fecha_llegada:string|null;
  origen?:{nombre:string}|null; destino?:{nombre:string}|null;
  detalle_movimientos?:{cantidad:number; productos:{nombre:string}|null; equipos_serializados:{numero_serie:string}|null}[];
};
