import Image from "next/image";
import { redirect } from "next/navigation";
import { getCurrentEmployee } from "@/lib/auth";
import {
  CLUSTER_LABELS,
  currentMonthStr,
  formatMonthLabel,
  getClusterOverview,
  getConsolidatedSummary,
  getFleetRanking,
  getFleetRankingByCluster,
  getGlobalOverview,
  getOperatorEcoData,
  HISTORY_MONTHS,
  isFleetManager,
  isForkliftOperator,
} from "@/lib/ecodrive";
import { logoutAction } from "@/app/logout/actions";
import BrandLogo from "@/components/BrandLogo";
import EcoScoreCard from "@/components/EcoScoreCard";
import EcoRankingTable from "@/components/EcoRankingTable";
import EcoRankingByCluster from "@/components/EcoRankingByCluster";
import EcoConsolidatedSummary from "@/components/EcoConsolidatedSummary";
import EcoPersonalTrend from "@/components/EcoPersonalTrend";
import EcoOverviewCard from "@/components/EcoOverviewCard";
import EcoMonthPicker from "@/components/EcoMonthPicker";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string }>;
}) {
  const employee = await getCurrentEmployee();
  if (!employee) {
    redirect("/login");
  }

  const { mes } = await searchParams;
  const month = mes && /^\d{4}-\d{2}$/.test(mes) ? mes : currentMonthStr();

  const [isOperator, isManager] = await Promise.all([
    Promise.resolve(isForkliftOperator(employee)),
    isFleetManager(employee),
  ]);

  const [
    operatorData,
    ranking,
    rankingByCluster,
    consolidatedSummary,
    globalOverview,
    clusterOverviewAB,
    clusterOverviewC,
  ] = await Promise.all([
    isOperator ? getOperatorEcoData(employee.id, month) : Promise.resolve(null),
    isManager ? getFleetRanking(month) : Promise.resolve(null),
    isManager ? getFleetRankingByCluster(month) : Promise.resolve(null),
    isOperator || isManager ? getConsolidatedSummary() : Promise.resolve(null),
    isManager ? getGlobalOverview(month) : Promise.resolve(null),
    isManager ? getClusterOverview(month, "AB") : Promise.resolve(null),
    isManager ? getClusterOverview(month, "C") : Promise.resolve(null),
  ]);

  const ownSummary = consolidatedSummary?.find(
    (s) => s.employeeId === employee.id
  );

  return (
    <div className="page-shell">
      <div className="top-bar">
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <BrandLogo height={28} />
          <Image
            src="/brand/ecodrive-mark.png"
            alt="EcoDrive"
            width={1000}
            height={290}
            style={{ height: 24, width: "auto" }}
          />
          <div style={{ borderLeft: "1px solid var(--border)", paddingLeft: 12 }}>
            <div className="brand-title" style={{ fontSize: 16, marginBottom: 0 }}>
              EcoDrive — Empilhadeiras
            </div>
            <div className="muted">{employee.fullName}</div>
          </div>
        </div>
        <form action={logoutAction}>
          <button className="btn btn-secondary" type="submit">
            Sair
          </button>
        </form>
      </div>

      <div style={{ width: "100%", maxWidth: 720 }}>
        <EcoMonthPicker month={month} />

        {!isOperator && !isManager && (
          <div className="empty-state">
            O EcoDrive ainda não tem dados para o seu perfil.
          </div>
        )}

        {isOperator && operatorData && <EcoScoreCard data={operatorData} />}

        {isOperator && ownSummary && (
          <EcoPersonalTrend summary={ownSummary} months={HISTORY_MONTHS} />
        )}

        {isManager && globalOverview && (
          <EcoOverviewCard title="Visão geral da frota" overview={globalOverview} />
        )}

        {isManager && (clusterOverviewAB || clusterOverviewC) && (
          <div
            style={{
              display: "flex",
              gap: 16,
              marginTop: 16,
              flexWrap: "wrap",
            }}
          >
            {clusterOverviewAB && (
              <div style={{ flex: "1 1 260px" }}>
                <EcoOverviewCard
                  title={CLUSTER_LABELS.AB}
                  overview={clusterOverviewAB}
                />
              </div>
            )}
            {clusterOverviewC && (
              <div style={{ flex: "1 1 260px" }}>
                <EcoOverviewCard
                  title={CLUSTER_LABELS.C}
                  overview={clusterOverviewC}
                />
              </div>
            )}
          </div>
        )}

        {isManager && ranking && (
          <EcoRankingTable entries={ranking} monthLabel={formatMonthLabel(month)} />
        )}

        {isManager && rankingByCluster && (
          <EcoRankingByCluster byCluster={rankingByCluster} />
        )}

        {isManager && consolidatedSummary && (
          <EcoConsolidatedSummary
            summary={consolidatedSummary}
            months={HISTORY_MONTHS}
          />
        )}
      </div>
    </div>
  );
}
