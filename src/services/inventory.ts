import { supabase } from '../lib/supabase';
import type {Category, Consumable, Deposit, Equipment, Movement, MovementType, Product} from '../types/database';

export type MovementItem = {id_producto:number; cantidad:number; id_equipo?:number; numero_serie?:string; direccion_mac?:string|null};
export type MovementInput = {tipo:MovementType; origen:number|null; destino:number|null; observaciones:string; items:MovementItem[]};

const MOVEMENT_SELECT = '*, origen:depositos!id_deposito_origen(nombre), destino:depositos!id_deposito_destino(nombre), detalle_movimientos(cantidad, productos(nombre), equipos_serializados(numero_serie))';

export const inventory = {
  deposits: async () => { const {data,error}=await supabase.from('depositos').select('*').order('nombre'); if(error) throw error; return data as Deposit[]; },
  categories: async () => { const {data,error}=await supabase.from('categorias').select('*').order('nombre'); if(error) throw error; return data as Category[]; },
  products: async () => { const {data,error}=await supabase.from('productos').select('*, categorias(nombre)').order('nombre'); if(error) throw error; return data as (Product & {categorias?:{nombre:string}|null})[]; },
  equipment: async () => { const {data,error}=await supabase.from('equipos_serializados').select('*, productos(nombre,marca,modelo), depositos(nombre)').order('actualizado_en',{ascending:false}); if(error) throw error; return data as (Equipment & {productos?:Product; depositos?:Deposit})[]; },
  consumables: async () => { const {data,error}=await supabase.from('stock_consumibles').select('*, productos(nombre,marca,unidad_medida), depositos(nombre)').order('id',{ascending:false}); if(error) throw error; return data as (Consumable & {productos?:Product; depositos?:Deposit})[]; },
  movements: async (limit:number|null=50) => { let q=supabase.from('movimientos').select(MOVEMENT_SELECT).order('fecha_hora',{ascending:false}); if(limit) q=q.limit(limit); const {data,error}=await q; if(error) throw error; return data as unknown as Movement[]; },
  product: async (id:number) => { const {data,error}=await supabase.from('productos').select('*, categorias(nombre)').eq('id',id).maybeSingle(); if(error) throw error; return data as (Product & {categorias?:{nombre:string}|null})|null; },
  updateProduct: async (id:number, payload: Partial<Pick<Product,'nombre'|'marca'|'modelo'|'id_categoria'|'unidad_medida'>>) => { const {data,error}=await supabase.from('productos').update(payload).eq('id',id).select().maybeSingle(); if(error) throw error; if(!data) throw new Error('No se pudo guardar. Verificá que tengas rol de administrador.'); return data as Product; },
  deleteProduct: async (id:number) => { const {data,error}=await supabase.from('productos').delete().eq('id',id).select('id'); if(error) throw error; if(!data||data.length===0) throw new Error('No se pudo eliminar. Verificá que tengas rol de administrador.'); },
  createProduct: async (payload: Omit<Product,'id'|'creado_en'>) => { const {data,error}=await supabase.from('productos').insert(payload).select().single(); if(error) throw error; return data as Product; },
  addCategory: async (nombre:string) => { const {data,error}=await supabase.from('categorias').insert({nombre}).select().single(); if(error) throw error; return data as Category; },
  createDeposit: async (payload: Omit<Deposit,'id'>) => { const {error}=await supabase.from('depositos').insert(payload); if(error) throw error; },
  confirmarLlegada: async (idMovimiento:number) => { const {error}=await supabase.rpc('confirmar_llegada',{p_id_movimiento:idMovimiento}); if(error) throw error; },
  cambiarEstadoEquipo: async (idEquipo:number, estado:'disponible'|'instalado'|'fallado') => { const {error}=await supabase.rpc('cambiar_estado_equipo',{p_id_equipo:idEquipo,p_estado:estado}); if(error) throw error; },
  // Toda alteración de stock pasa por la función transaccional de la base (ver supabase/policies_and_functions.sql)
  registrarMovimiento: async (m: MovementInput) => {
    const {data,error}=await supabase.rpc('registrar_movimiento',{
      p_tipo:m.tipo, p_id_deposito_origen:m.origen, p_id_deposito_destino:m.destino,
      p_observaciones:m.observaciones||null, p_items:m.items,
    });
    if(error) throw error;
    return data as number;
  },
};
