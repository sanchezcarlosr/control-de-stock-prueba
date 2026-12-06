// Los errores de Supabase (PostgrestError) no siempre son instancias de Error.
export function errMsg(e: unknown, fallback = 'Ocurrió un error inesperado'): string {
  if (e && typeof e === 'object' && 'message' in e && typeof (e as {message:unknown}).message === 'string') {
    return (e as {message:string}).message;
  }
  return fallback;
}
