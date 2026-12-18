import { useEffect, useState } from "react"
import { supabase } from "@/lib/chantan-db"
import type { RoomRecord } from "@/lib/minAllammahRooms"

export function useMinGameRoom(code: string) {
  const [room, setRoom] = useState<RoomRecord | null>(null)
  const [connection, setConnection] = useState<"connecting" | "connected" | "reconnecting">("connecting")
  const [error, setError] = useState("")

  useEffect(() => {
    if (!code) return
    let alive = true
    const load = async () => {
      const { data, error: queryError } = await supabase.from("min_game_rooms").select("id,code,status,phase,version,public_state").eq("code", code.toUpperCase()).maybeSingle()
      if (!alive) return
      if (queryError) { setError(queryError.message); setConnection("reconnecting"); return }
      if (!data) { setError("لم نعثر على غرفة بهذا الرمز."); setConnection("connected"); return }
      setRoom(data as RoomRecord); setError(""); setConnection("connected")
    }
    void load()
    const channel = supabase.channel(`min-room-${code}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "min_game_rooms", filter: `code=eq.${code.toUpperCase()}` }, (payload) => {
        if (alive) { setRoom(payload.new as RoomRecord); setError(""); setConnection("connected") }
      })
      .subscribe((status) => {
        if (!alive) return
        if (status === "SUBSCRIBED") setConnection("connected")
        else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") setConnection("reconnecting")
      })
    const retry = window.setInterval(() => { if (alive) void load() }, 8000)
    return () => { alive = false; window.clearInterval(retry); void supabase.removeChannel(channel) }
  }, [code])

  return { room, setRoom, connection, error }
}