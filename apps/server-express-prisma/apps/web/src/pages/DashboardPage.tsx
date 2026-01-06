import { useEffect, useState } from "react";
import { http } from "@/api/http";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

type HealthResponse = { ok: boolean };

export function DashboardPage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const data = await http.get<HealthResponse>("/health");
      setHealth(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setHealth(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="space-y-4">
      <div>
        <div className="text-xl font-semibold">概览</div>
        <div className="mt-1 text-sm text-muted-foreground">
          前端已接入路由 / shadcn 基础组件，默认通过 <code>/api</code>{" "}
          代理访问后端。
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>API 健康检查</CardTitle>
          <Button variant="secondary" onClick={load} disabled={loading}>
            {loading ? "检查中..." : "重新检查"}
          </Button>
        </CardHeader>
        <CardContent className="text-sm">
          {error ? (
            <div className="text-destructive">
              请求失败：{error}
              <div className="mt-2 text-muted-foreground">
                确认已启动后端：<code>pnpm -C apps/api dev</code>（默认{" "}
                <code>http://localhost:3000</code>）
              </div>
            </div>
          ) : health ? (
            <div>
              后端状态：<span className="font-medium">{String(health.ok)}</span>
            </div>
          ) : (
            <div className="text-muted-foreground">加载中...</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

