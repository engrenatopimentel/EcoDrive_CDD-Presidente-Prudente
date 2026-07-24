import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentEmployee } from "@/lib/auth";
import BrandLogo from "@/components/BrandLogo";

export default async function Home() {
  const employee = await getCurrentEmployee();
  if (employee) {
    redirect("/dashboard");
  }

  return (
    <div className="page-shell">
      <div className="card" style={{ marginTop: "8vh", textAlign: "center" }}>
        <div className="brand-header" style={{ alignItems: "center" }}>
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
          Eficiência que movimenta resultados e o futuro.
        </p>
        <Link href="/login" className="btn" style={{ display: "inline-flex" }}>
          Entrar
        </Link>
      </div>
    </div>
  );
}
