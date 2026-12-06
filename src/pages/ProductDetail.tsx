import {useEffect,useState} from 'react';
import {useNavigate,useParams} from 'react-router-dom';
import {ArrowLeft,Save,Trash2} from 'lucide-react';
import {inventory} from '../services/inventory';
import type {Category,Product} from '../types/database';
import {useAuth} from '../context/AuthContext';
import {errMsg} from '../lib/errors';
import EmptyState from '../components/EmptyState';

type Form = {nombre:string; marca:string; modelo:string; id_categoria:string; unidad_medida:string};

function toForm(p:Product):Form{
  return {nombre:p.nombre, marca:p.marca||'', modelo:p.modelo||'', id_categoria:p.id_categoria?String(p.id_categoria):'', unidad_medida:p.unidad_medida};
}

export default function ProductDetail(){
  const {id} = useParams();
  const productId = Number(id);
  const navigate = useNavigate();
  const {isAdmin} = useAuth();

  const [product,setProduct] = useState<Product|null>(null);
  const [cats,setCats] = useState<Category[]>([]);
  const [form,setForm] = useState<Form|null>(null);
  const [existencias,setExistencias] = useState(0);
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [success,setSuccess] = useState('');

  useEffect(()=>{
    (async()=>{
      try{
        const [p,c,eq,co] = await Promise.all([inventory.product(productId),inventory.categories(),inventory.equipment(),inventory.consumables()]);
        setCats(c);
        if(p){
          setProduct(p); setForm(toForm(p));
          setExistencias(p.es_serializado
            ? eq.filter(x=>x.id_producto===p.id).length
            : co.filter(x=>x.id_producto===p.id).reduce((s,x)=>s+Number(x.cantidad_actual),0));
        }
      }catch(e){ setError(errMsg(e,'No se pudo cargar el producto')); }
      finally{ setLoading(false); }
    })();
  },[productId]);

  async function save(e:React.FormEvent){
    e.preventDefault(); if(!product||!form) return;
    setError(''); setSuccess(''); setBusy(true);
    try{
      const updated = await inventory.updateProduct(product.id,{
        nombre:form.nombre.trim(), marca:form.marca.trim()||null, modelo:form.modelo.trim()||null,
        id_categoria:form.id_categoria?Number(form.id_categoria):null,
        ...(product.es_serializado?{}:{unidad_medida:form.unidad_medida.trim()||'unidad'}),
      });
      setProduct(updated); setForm(toForm(updated)); setSuccess('Cambios guardados.');
    }catch(err){ setError(errMsg(err,'No se pudo guardar')); }
    finally{ setBusy(false); }
  }

  async function remove(){
    if(!product) return;
    if(!window.confirm(`¿Eliminar "${product.nombre}"? Esta acción no se puede deshacer.`)) return;
    setError(''); setSuccess(''); setBusy(true);
    try{
      await inventory.deleteProduct(product.id);
      navigate('/productos',{replace:true});
    }catch(err){
      const code = (err as {code?:string})?.code;
      setError(code==='23503'
        ? 'No se puede eliminar: el producto tiene existencias o movimientos registrados.'
        : errMsg(err,'No se pudo eliminar'));
      setBusy(false);
    }
  }

  const back = <button type="button" className="back-btn" onClick={()=>navigate('/productos')}><ArrowLeft size={16}/> Productos</button>;
  if(loading) return <>{back}<div className="empty">Cargando producto...</div></>;
  if(!product||!form) return <>{back}{error&&<div className="notice warning">{error}</div>}<EmptyState text="No se encontró el producto"/></>;

  const set = (patch:Partial<Form>) => setForm({...form,...patch});
  const readOnly = !isAdmin;

  return <>
    {back}
    <div className="page-heading">
      <div><span className="eyebrow">DETALLE DE PRODUCTO</span><h1>{product.nombre}</h1>
        <p>{readOnly?'Solo los administradores pueden modificar productos':'Editá los datos y guardá los cambios'}</p></div>
    </div>
    {error&&<div className="notice warning">{error}</div>}
    {success&&<div className="notice success">{success}</div>}

    <form className="panel detail-form" onSubmit={save}>
      <label>Nombre *<input required disabled={readOnly} value={form.nombre} onChange={e=>set({nombre:e.target.value})}/></label>
      <div className="form-grid">
        <label>Marca<input disabled={readOnly} value={form.marca} onChange={e=>set({marca:e.target.value})}/></label>
        <label>Modelo<input disabled={readOnly} value={form.modelo} onChange={e=>set({modelo:e.target.value})}/></label>
      </div>
      <label>Categoría
        <select disabled={readOnly} value={form.id_categoria} onChange={e=>set({id_categoria:e.target.value})}>
          <option value="">Sin categoría</option>{cats.map(c=><option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
      </label>
      <label>Tipo de control
        <select disabled value={product.es_serializado?'serial':'consumible'}>
          <option value="serial">Equipo serializado</option><option value="consumible">Consumible por cantidad</option>
        </select>
        <span className="hint">El tipo no se puede cambiar una vez creado el producto.</span>
      </label>
      {!product.es_serializado&&<label>Unidad de medida<input required disabled={readOnly} value={form.unidad_medida} onChange={e=>set({unidad_medida:e.target.value})}/></label>}

      <div className="stock-summary">
        <span>Existencias actuales</span>
        <strong>{existencias.toLocaleString('es-AR')} {product.es_serializado?'equipos':product.unidad_medida}</strong>
      </div>

      {isAdmin&&<div className="detail-actions">
        <button type="button" className="secondary danger" disabled={busy} onClick={remove}><Trash2 size={16}/> Eliminar</button>
        <button className="primary" disabled={busy}><Save size={16}/> {busy?'Guardando...':'Guardar'}</button>
      </div>}
    </form>
  </>;
}
