import { proxyPut } from "@/lib/api-proxy"

export async function PUT(request: Request) {
  return proxyPut("/workout-logs-order", request)
}
