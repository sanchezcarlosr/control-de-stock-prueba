import {useEffect,useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {Plus,Search,Package,Boxes} from 'lucide-react';
import {inventory} from '../services/inventory';
import type {Category,Deposit,Product} from '../types/database';
import EmptyState from '../components/EmptyState';
import {useAuth} from '../context/AuthContext';
import {errMsg} from '../lib/errors';
import ExportButton from '../components/ExportButton';
import ScanField from '../components/ScanField';
import {exportToExcel} from '../lib/exportExcel';
import {normalizeMac} from '../lib/barcode';

const emptyForm = {nombre:'',marca:'',modelo:'',id_categoria:'',es_serializado:true,unidad_medida:'unidad',id_deposito:'',identificador:'',mac:'',cantidad:'0'};

export default function Products(){
  const {isAdmin} = useAuth();
  const navigate = useNavigate();
  const [products,setProducts] = useState<(Product&{categorias?:{nombre:string}|null})[]>([]);
  const [cats,setCats] = useState<Category[]>([]);
  const [deposits,setDeposits] = useState<Deposit[]>([]);
  const [query,setQuery] = useState('');
  const [open,setOpen] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [formError,setFormError] = useState('');
  const [newCat,setNewCat] = useState('');
  const [form,setForm] = useState(emptyForm);

  async function load(){
    try{
      const [p,c,d] = await Promise.all([inventory.products(),inventory.categories(),inventory.deposits()]);
      setProducts(p);setCats(c);setDeposits(d);
    }catch(e){ setError(errMsg(e,'Error al cargar datos')); }
  }
  useEffect(()=>{load()},[]);

  async function addCategory(){
    const nombre = newCat.trim(); if(!nombre) return;
    try{
      const c = await inventory.addCategory(nombre);
      setCats(prev=>[...prev,c].sort((a,b)=>a.nombre.localeCompare(b.nombre)));
      setForm(f=>({...f,id_categoria:String(c.id)})); setNewCat('');
    }catch(e){ setFormError(errMsg(e,'No se pudo crear la categoría')); }
  }

  async function save(e:React.FormEvent){
    e.preventDefault(); setFormError(''); setError('');
    const withStock = Boolean(form.id_deposito);
    if(withStock && form.es_serializado && !form.identificador.trim()) return setFormError('Ingresá el número de serie');
    setBusy(true);
    try{
      const p = await inventory.createProduct({
        nombre:form.nombre.trim(), marca:form.marca.trim()||null, modelo:form.modelo.trim()||null,
        id_categoria:form.id_categoria?Number(form.id_categoria):null,
        es_serializado:form.es_serializado, unidad_medida:form.es_serializado?'unidad':form.unidad_medida.trim()||'unidad',
      });
      // El stock inicial se carga como un "ingreso" para que quede registrado en el historial
      if(withStock){
        const qty = Number(form.cantidad);
        if(form.es_serializado || qty>0){
          try{
            await inventory.registrarMovimiento({
              tipo:'ingreso', origen:null, destino:Number(form.id_deposito), observaciones:`Alta inicial de ${p.nombre}`,
              items:[form.es_serializado
                ? {id_producto:p.id,cantidad:1,numero_serie:form.identificador.trim(),direccion_mac:form.mac.trim()||null}
                : {id_producto:p.id,cantidad:qty}],
            });
          }catch(err){ setError(`El producto se creó, pero no se pudo cargar el stock inicial: ${errMsg(err)}`); }
        }
      }
      setOpen(false); setForm(emptyForm); await load();
    }catch(err){ setFormError(errMsg(err,'No se pudo guardar el producto')); }
    finally{ setBusy(false); }
  }

  const filtered = products.filter(p=>[p.nombre,p.marca,p.modelo].join(' ').toLowerCase().includes(query.toLowerCase()));

  const exportProducts = () => exportToExcel('productos','Productos',
    [{header:'Producto',key:'nombre',width:30},{header:'Marca',key:'marca'},{header:'Modelo',key:'modelo'},{header:'Categoría',key:'categoria'},{header:'Tipo',key:'tipo'},{header:'Unidad',key:'unidad',width:12}],
    filtered.map(x=>({nombre:x.nombre,marca:x.marca,modelo:x.modelo,categoria:x.categorias?.nombre||'',tipo:x.es_serializado?'Serializado':'Consumible',unidad:x.unidad_medida})));

  return <>
    <div className="page-heading">
      <div><span className="eyebrow">CATÁLOGO</span><h1>Productos</h1><p>Administrá equipos y consumibles</p></div>
      <div className="head-actions"><ExportButton onExport={exportProducts}/>{isAdmin&&<button className="primary" onClick={()=>{setFormError('');setOpen(true)}}><Plus size={18}/> Nuevo</button>}</div>
    </div>
    {error&&<div className="notice warning">{error}</div>}
    <div className="searchbox"><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar por nombre, marca o modelo..."/></div>
    <div className="product-list">{filtered.length===0?<EmptyState text="No hay productos para mostrar"/>:filtered.map(p=>
      <article className="product-card clickable" key={p.id} role="button" tabIndex={0} onClick={()=>navigate(`/productos/${p.id}`)} onKeyDown={e=>{if(e.key==='Enter')navigate(`/productos/${p.id}`)}}>
        <div className="product-icon">{p.es_serializado?<Boxes/>:<Package/>}</div>
        <div className="product-info"><b>{p.nombre}</b><span>{[p.marca,p.modelo].filter(Boolean).join(' · ')||'Sin marca/modelo'}</span>
          <small>{p.categorias?.nombre||'Sin categoría'} · {p.es_serializado?'Serializado':`Consumible (${p.unidad_medida})`}</small></div>
        <span className="chevron">›</span>
      </article>)}</div>

    {open&&<div className="modal-backdrop"><form className="modal" onSubmit={save}>
      <div className="modal-head"><div><h2>Nuevo producto</h2><p>Completá los datos del artículo</p></div>
        <button type="button" className="close" onClick={()=>setOpen(false)}>×</button></div>
      <label>Nombre del producto *<input required value={form.nombre} onChange={e=>setForm({...form,nombre:e.target.value})} placeholder="Ej. Router Gigabit"/></label>
      <div className="form-grid">
        <label>Marca<input value={form.marca} onChange={e=>setForm({...form,marca:e.target.value})}/></label>
        <label>Modelo<ScanField value={form.modelo} onChange={v=>setForm({...form,modelo:v})}/></label>
      </div>
      <label>Categoría
        <select value={form.id_categoria} onChange={e=>setForm({...form,id_categoria:e.target.value})}>
          <option value="">Sin categoría</option>{cats.map(c=><option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
      </label>
      <div className="inline-row">
        <input value={newCat} onChange={e=>setNewCat(e.target.value)} placeholder="Nueva categoría..."/>
        <button type="button" className="secondary" onClick={addCategory}>Agregar</button>
      </div>
      <label>Tipo de control
        <select value={form.es_serializado?'serial':'consumible'} onChange={e=>setForm({...form,es_serializado:e.target.value==='serial',unidad_medida:e.target.value==='serial'?'unidad':form.unidad_medida})}>
          <option value="serial">Equipo serializado</option><option value="consumible">Consumible por cantidad</option>
        </select>
      </label>
      {!form.es_serializado&&<label>Unidad de medida<input required value={form.unidad_medida} onChange={e=>setForm({...form,unidad_medida:e.target.value})} placeholder="metros, unidad, rollo..."/></label>}
      <label>Depósito inicial
        <select value={form.id_deposito} onChange={e=>setForm({...form,id_deposito:e.target.value})}>
          <option value="">Solo crear catálogo</option>{deposits.map(d=><option key={d.id} value={d.id}>{d.nombre} · {d.provincia}</option>)}
        </select>
      </label>
      {form.id_deposito&&(form.es_serializado
        ? <><label>Número de serie *<ScanField required value={form.identificador} onChange={v=>setForm({...form,identificador:v})}/></label>
            <label>Dirección MAC<ScanField format={normalizeMac} value={form.mac} onChange={v=>setForm({...form,mac:v})}/></label></>
        : <label>Cantidad inicial<input type="number" min="0" step="0.01" required value={form.cantidad} onChange={e=>setForm({...form,cantidad:e.target.value})}/></label>)}
      {formError&&<div className="notice warning">{formError}</div>}
      <div className="modal-actions">
        <button type="button" className="secondary" onClick={()=>setOpen(false)}>Cancelar</button>
        <button className="primary" disabled={busy}>{busy?'Guardando...':'Guardar producto'}</button>
      </div>
    </form></div>}
  </>;
}
