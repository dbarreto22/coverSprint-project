import { redirect } from "next/navigation";
import { signIn } from "./actions";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function Home({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) redirect("/dashboard");
  const { error } = await searchParams;
  return <main className="stack" style={{ maxWidth: 480 }}>
    <section className="card stack">
      <div><span className="pill">Gimnasios y clubes</span><h1>Cobertura de clases</h1><p className="muted">Ingresá para gestionar ausencias y reemplazos de tu institución.</p></div>
      {error && <p className="error">No se pudo iniciar sesión. Revisá tus credenciales e intentá de nuevo.</p>}
      <form action={signIn} className="stack">
        <label>Email<input name="email" type="email" autoComplete="username" required /></label>
        <label>Contraseña<input name="password" type="password" autoComplete="current-password" required /></label>
        <button type="submit">Ingresar</button>
      </form>
    </section>
  </main>;
}
