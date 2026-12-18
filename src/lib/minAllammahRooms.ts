import { supabase } from "@/lib/chantan-db"

export type TeamId = "green" | "blue"
export type PublicPlayer = { id: string; name: string; team: TeamId; ready: boolean; connected: boolean }
export type RevealedAnswer = { index: number; text: string; points: number }
export type PublicGameState = {
  hostName: string
  players: PublicPlayer[]
  teamNames: Record<TeamId, string>
  settings: Record<string, unknown>
  questionVisibility: "hidden" | "visible"
  question: string | null
  category: string | null
  answerCount: number | null
  revealedAnswers: RevealedAnswer[]
  scores: Record<TeamId, number>
  roundPot: number
  roundIndex: number
  strikes: number
  allowedStrikes: number
  buzzerOpen: boolean
  buzzWinner: { playerId: string; name: string; team: TeamId; acceptedAt: string } | null
  activeTeam?: TeamId
  roundWinner?: TeamId
  pauseReason?: string | null
}
export type RoomRecord = { id: string; code: string; status: string; phase: string; version: number; public_state: PublicGameState }
export type HostQuestion = { category: string; question: string; answers: { text: string; points: number; aliases: string[] }[] }

export const roomStorageKey = "min-allammah-session"
export function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(24))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")
}
export function randomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
  const bytes = crypto.getRandomValues(new Uint8Array(6))
  return Array.from(bytes, (value) => alphabet[value % alphabet.length]).join("")
}

export async function createRoom(hostName: string, settings: Record<string, unknown>) {
  const id = crypto.randomUUID()
  const code = randomCode()
  const token = randomToken()
  const { data, error } = await supabase.rpc("min_game_create_room", {
    p_id: id, p_code: code, p_host_token: token, p_host_name: hostName, p_settings: settings,
  })
  if (error) throw error
  const session = { role: "host", id, code, token, playerId: id }
  localStorage.setItem(roomStorageKey, JSON.stringify(session))
  return { room: data as RoomRecord, session }
}

export async function joinRoom(code: string, name: string, team: TeamId) {
  const playerId = crypto.randomUUID()
  const token = randomToken()
  const { data, error } = await supabase.rpc("min_game_join_room", {
    p_code: code.trim().toUpperCase(), p_player_id: playerId, p_player_token: token, p_name: name, p_team: team,
  })
  if (error) throw error
  const room = data as RoomRecord
  const session = { role: "player", id: room.id, code: room.code, token, playerId }
  localStorage.setItem(roomStorageKey, JSON.stringify(session))
  return { room, session }
}

export async function playerAction(session: any, action: string, payload: Record<string, unknown> = {}) {
  const { data, error } = await supabase.rpc("min_game_player_action", {
    p_code: session.code, p_player_id: session.playerId, p_player_token: session.token, p_action: action, p_payload: payload,
  })
  if (error) throw error
  return data as RoomRecord
}

export async function hostAction(session: any, room: RoomRecord, action: string, payload: Record<string, unknown> = {}) {
  const rpc = action === "finish_round" ? "min_game_finalize_round" : action === "next_round" ? "min_game_next_round" : "min_game_host_action"
  const args = action === "finish_round"
    ? { p_code: session.code, p_host_token: session.token, p_expected_version: room.version, p_steal_answer: String(payload.answer || "") }
    : action === "next_round"
      ? { p_code: session.code, p_host_token: session.token, p_expected_version: room.version }
      : { p_code: session.code, p_host_token: session.token, p_expected_version: room.version, p_action: action, p_payload: payload }
  const { data, error } = await supabase.rpc(rpc, args as any)
  if (error) throw error
  return data as RoomRecord
}

export async function getHostPrivate(session: any) {
  const { data, error } = await supabase.rpc("min_game_host_private", { p_code: session.code, p_host_token: session.token })
  if (error) throw error
  return data as { question: HostQuestion | null; events: unknown[] }
}