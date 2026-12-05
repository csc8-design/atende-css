import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useNavigate } from "react-router-dom";
import { useBranding } from "@/hooks/useBranding";
import { LOGIN_TRANSITION_EVENT } from "@/components/auth/LoginTransition";

const Auth = () => {
  const { signIn, signUp } = useAuth();
  const navigate = useNavigate();
  const { branding } = useBranding();
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);

    if (isLogin) {
      const { error } = await signIn(email, password);
      if (error) {
        setError(error.message);
      } else {
        window.dispatchEvent(new Event(LOGIN_TRANSITION_EVENT));
        navigate("/", { replace: true });
      }
    } else {
      const { error } = await signUp(email, password, fullName);
      if (error) {
        setError(error.message);
      } else {
        setSuccess("Conta criada! Verifique seu email para confirmar.");
      }
    }
    setLoading(false);
  };

  const activeLogo = branding.logo_light_url || branding.logo_url || "/css-logo.png";
  const inputClass = "w-full rounded-[10px] px-4 py-3 text-sm outline-none transition-all border border-border bg-card text-card-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/15";

  return (
    <div className="auth-page relative min-h-[100dvh] flex items-center justify-center px-6 py-12">
      <div className="w-full max-w-[360px]">
        <div className="text-center mb-7">
          <img
            src={activeLogo}
            alt={`${branding.platform_name} Logo`}
            className="h-14 max-w-[240px] w-auto object-contain mx-auto mb-4"
          />
          <h1 className="text-[26px] font-semibold tracking-tight text-[hsl(var(--auth-foreground))]">
            {branding.platform_name}
          </h1>
          <p className="text-sm mt-1.5 text-[hsl(var(--auth-subtitle))]">
            {branding.login_text}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {!isLogin && (
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required={!isLogin}
              aria-label="Nome completo"
              placeholder="Nome completo"
              className={inputClass}
            />
          )}

          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            aria-label="E-mail corporativo"
            placeholder={branding.email_placeholder}
            autoComplete="email"
            className={inputClass}
          />

          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
            aria-label="Senha"
            placeholder="Senha"
            autoComplete={isLogin ? "current-password" : "new-password"}
            className={inputClass}
          />

          {error && (
            <p role="alert" className="rounded-[10px] px-3 py-2 text-sm bg-destructive/10 text-destructive">
              {error}
            </p>
          )}
          {success && (
            <p role="status" className="rounded-[10px] px-3 py-2 text-sm bg-success/10 text-success">
              {success}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-[10px] py-3 text-sm font-semibold bg-primary text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
          >
            {loading ? "Aguarde..." : isLogin ? "Entrar" : "Criar conta"}
          </button>
        </form>

        <div className="mt-5 text-center">
          <p className="text-xs text-[hsl(var(--auth-subtitle))]">
            {isLogin ? "Não tem conta?" : "Já tem conta?"}{" "}
            <button
              type="button"
              onClick={() => {
                setIsLogin(!isLogin);
                setError("");
                setSuccess("");
              }}
              className="font-semibold text-primary hover:underline"
            >
              {isLogin ? "Cadastre-se" : "Faça login"}
            </button>
          </p>
        </div>
      </div>

      <p className="absolute inset-x-0 bottom-5 px-6 text-center text-[11px] text-[hsl(var(--auth-footer))]">
        {branding.login_footer}
      </p>
    </div>
  );
};

export default Auth;
