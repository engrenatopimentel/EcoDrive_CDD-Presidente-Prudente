import Image from "next/image";
import { redirect } from "next/navigation";
import { getCurrentEmployee } from "@/lib/auth";
import BrandLogo from "@/components/BrandLogo";
import LoginForm from "./LoginForm";

export default async function LoginPage() {
  const employee = await getCurrentEmployee();
  if (employee) {
    redirect("/dashboard");
  }

  return (
    <div className="page-shell">
      <div className="card" style={{ marginTop: "8vh" }}>
        <div className="brand-header">
          <BrandLogo height={44} />
          <Image
            src="/brand/ecodrive-mark.png"
            alt="EcoDrive"
            width={1000}
            height={290}
            style={{ height: 40, width: "auto" }}
          />
        </div>
        <div className="brand-title">EcoDrive — Empilhadeiras</div>
        <p className="subtitle">
          Acompanhe sua média de consumo. Entre com seu CPF ou Matrícula.
        </p>
        <LoginForm />
      </div>
    </div>
  );
}
