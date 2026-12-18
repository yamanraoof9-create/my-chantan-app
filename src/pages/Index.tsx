import { useEffect, useState, type FormEvent } from "react"
import { ArrowLeft, Bell, Check, ChevronLeft, CircleHelp, Copy, DoorOpen, Gamepad2, Pause, Play, Plus, Share2, ShieldCheck, UsersRound, Volume2, VolumeX, Wifi, X } from "lucide-react"
import { useMinGameRoom } from "@/hooks/useMinGameRoom"
import { gameCategories } from "@/data/gameCategories"
import { createRoom, getHostPrivate, hostAction, joinRoom, playerAction, type HostQuestion, type RoomRecord, type TeamId } from "@/lib/minAllammahRooms"

const initialAnswers = [{ text: "", points: 35, aliases: [] }, { text: "", points: 25, aliases: [] }, { text: "", points: 18, aliases: [] }, { text: "", points: 12, aliases: [] }, { text: "", points: 10, aliases: [] }]
const cleanMessage = (error: unknown) => error instanceof Error ? error.message : "حدث خطأ غير متوقع. حاول مرة أخرى."

export default function Index() {
  const saved = (() => { try { return JSON.parse(localStorage.getItem("min-allammah-session") || "null") } catch { return null } })()
  const [screen, setScreen] = useState<"home" | "setup" | "join" | "room" | "help">(saved?.code ? "room" : new URLSearchParams(location.search).has("room") ? "join" : "home")
  const [session, setSession] = useState<any>(saved)
  const [code, setCode] = useState(saved?.code || new URLSearchParams(location.search).get("room") || "")
  const { room, setRoom, connection, error: roomError } = useMinGameRoom(code)
  const [name, setName] = useState("")
  const [hostName, setHostName] = useState("")
  const [team, setTeam] = useState<TeamId>("green")
  const [teamNames, setTeamNames] = useState({ green: "الفريق الأخضر", blue: "الفريق الأزرق" })
  const [rounds, setRounds] = useState(6)
  const [multiplier, setMultiplier] = useState(1)
  const [allowedStrikes, setAllowedStrikes] = useState(3)
  const [selectedCategories, setSelectedCategories] = useState(["islamic", "animals", "nature", "general-knowledge"])
  const [question, setQuestion] = useState("")
  const [category, setCategory] = useState("عام")
  const [answers, setAnswers] = useState(initialAnswers)
  const [hostQuestion, setHostQuestion] = useState<HostQuestion | null>(null)
  const [stealAnswer, setStealAnswer] = useState("")
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const [sound, setSound] = useState(true)
  const [wakeMessage, setWakeMessage] = useState("")

  const isHost = session?.role === "host"
  const state = room?.public_state

  useEffect(() => {
    if (!isHost || !session?.code) return
    let live = true
    void getHostPrivate(session).then((result) => {
      if (live && result.question) {
        setHostQuestion(result.question)
        setQuestion(result.question.question)
        setCategory(result.question.category)
        setAnswers(result.question.answers)
      } else if (live) {
        setHostQuestion(null)
        setQuestion("")
        setAnswers(initialAnswers)
      }
    }).catch(() => undefined)
    return () => { live = false }
  }, [isHost, session, room?.version])

  useEffect(() => {
    document.title = "مين اللماح؟ — واجه أصدقاءك"
    return () => { document.title = "مين اللماح؟ — واجه أصدقاءك" }
  }, [])

  const run = async (job: () => Promise<RoomRecord>) => {
    setBusy(true); setMessage("")
    try { setRoom(await job()); return true } catch (error) { setMessage(cleanMessage(error)); return false } finally { setBusy(false) }
  }
  const doHost = (action: string, payload: Record<string, unknown> = {}) => {
    if (!room || !session) return
    return run(() => hostAction(session, room, action, payload))
  }
  const doPlayer = (action: string, payload: Record<string, unknown> = {}) => {
    if (!session) return
    return run(() => playerAction(session, action, payload))
  }
  const chooseTeam = (next: TeamId) => setTeam(next)
  const toggleCategory = (id: string) => setSelectedCategories((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])
  const startCreate = async (event: FormEvent) => {
    event.preventDefault()
    if (!hostName.trim() || !selectedCategories.length) { setMessage("أدخل اسم المضيف واختر فئة واحدة على الأقل."); return }
    setBusy(true); setMessage("")
    try {
      const { room: created, session: hostSession } = await createRoom(hostName.trim(), { teamNames, rounds, allowedStrikes, multiplier, categories: selectedCategories })
      setSession(hostSession); setCode(created.code); setRoom(created); setCategory(gameCategories.find((item) => item.id === selectedCategories[0])?.label || "إسلاميات"); setScreen("room"); history.replaceState(null, "", `/?room=${created.code}`)
    } catch (error) { setMessage(cleanMessage(error)) } finally { setBusy(false) }
  }
  const submitJoin = async (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim() || code.trim().length !== 6) { setMessage("أدخل اسمك ورمز الغرفة المكوّن من ستة أحرف."); return }
    setBusy(true); setMessage("")
    try {
      const result = await joinRoom(code, name.trim(), team)
      setSession(result.session); setCode(result.room.code); setRoom(result.room); setScreen("room"); history.replaceState(null, "", `/?room=${result.room.code}`)
    } catch (error) { setMessage(cleanMessage(error)) } finally { setBusy(false) }
  }
  const copyCode = async () => {
    if (!room) return
    try { await navigator.clipboard.writeText(room.code); setMessage("نُسخ رمز الغرفة.") } catch { setMessage(`رمز الغرفة: ${room.code}`) }
  }
  const shareRoom = async () => {
    if (!room) return
    const url = `${location.origin}/?room=${room.code}`
    try { if (navigator.share) await navigator.share({ title: "مين اللماح؟", text: "انضم إلى غرفة اللعب", url }); else { await navigator.clipboard.writeText(url); setMessage("نُسخ رابط الدعوة.") } } catch { setMessage("يمكنك مشاركة رمز الغرفة يدوياً.") }
  }
  const startQuestion = (event: FormEvent) => {
    event.preventDefault()
    const total = answers.reduce((sum, answer) => sum + Number(answer.points || 0), 0)
    if (!question.trim() || answers.some((answer) => !answer.text.trim()) || total !== 100) { setMessage("أكمل السؤال والإجابات، واجعل مجموع النقاط ١٠٠."); return }
    const currentCategory = gameCategories.find((item) => item.id === category)?.label || category
    void doHost("start_question", { question: question.trim(), category: currentCategory, answers: answers.map((answer) => ({ ...answer, text: answer.text.trim() })) })
  }
  const requestWakeLock = async () => {
    const wakeLock = (navigator as Navigator & { wakeLock?: { request: (type: string) => Promise<{ addEventListener: (name: string, callback: () => void) => void }> } }).wakeLock
    if (!window.isSecureContext || !wakeLock) { setWakeMessage("أبقِ الشاشة مفتوحة أثناء إدارة اللعبة. هذا المتصفح أو الاتصال الحالي لا يدعم إبقاء الشاشة مضاءة تلقائياً."); return }
    try { await wakeLock.request("screen"); setWakeMessage("الشاشة نشطة") } catch { setWakeMessage("تعذر إبقاء الشاشة مضاءة — أبقِ الشاشة مفتوحة يدوياً") }
  }
  const startGame = () => { void doHost("start"); void requestWakeLock() }
  const closeRoom = () => { localStorage.removeItem("min-allammah-session"); setSession(null); setRoom(null); setCode(""); setScreen("home"); history.replaceState(null, "", "/") }
  const playerInRoom = state?.players.find((player) => player.id === session?.playerId)
  const greenPlayers = state?.players.filter((player) => player.team === "green") || []
  const bluePlayers = state?.players.filter((player) => player.team === "blue") || []

  return <main className="game-shell min-h-screen text-foreground">
    <header className="game-topbar"><a className="game-brand" href="/" onClick={(event) => { event.preventDefault(); setScreen("home") }}><span className="brand-stamp">م</span><span>مين اللماح؟</span></a><div className="top-actions"><span className={`connection-pill ${connection === "connected" ? "is-online" : ""}`}><Wifi size={15}/>{connection === "connected" ? "متصل" : connection === "connecting" ? "جارٍ الاتصال" : "إعادة الاتصال"}</span><button className="icon-button" aria-label={sound ? "كتم الصوت" : "تشغيل الصوت"} onClick={() => setSound(!sound)}>{sound ? <Volume2/> : <VolumeX/>}</button><button className="icon-button" aria-label="طريقة اللعب" onClick={() => setScreen("help")}><CircleHelp/></button></div></header>
    {(message || roomError) && <div className="toast-message" role="status">{message || roomError}<button onClick={() => { setMessage("") }} aria-label="إغلاق"><X size={16}/></button></div>}

    {screen === "home" && <>
      <section className="home-hero wrap">
        <div className="hero-copy"><div className="mini-sign"><Bell size={15}/> المواجهة تبدأ هنا</div><h1>مين <span>اللماح؟</span></h1><p>واجه أصدقاءك، اضغط الجرس في اللحظة المناسبة، واكتشف الإجابات الأكثر شيوعاً.</p><div className="hero-actions"><button className="button button-gold" onClick={() => setScreen("setup")}><Gamepad2 size={19}/> أنشئ غرفة</button><button className="button button-cream" onClick={() => setScreen("join")}><DoorOpen size={18}/> انضم إلى غرفة</button></div><button className="text-link" onClick={() => setScreen("help")}>كيف نلعب؟ <ArrowLeft size={16}/></button></div>
        <div className="hero-art"><img src="/assets/quiz-game-hero.webp" alt="مشهد احتفالي مجرد للعبة مين اللماح"/><div className="hero-art-caption"><span className="live-dot"/> فريقان، جرس واحد، وإجابات كثيرة</div></div>
      </section>
      <section className="home-rules wrap"><div className="section-heading"><span className="eyebrow">لحظات اللعب</span><h2>كل جولة لها حكاية</h2><p>من أول رنّة إلى آخر نقطة، تابعوا اللحظة معاً.</p></div><div className="visual-triptych"><article className="visual-tile"><img src="/assets/buzzer-showdown-art.webp" alt="جرس المواجهة بين الفريقين"/><div><b>١. اسبقهم إلى الجرس</b><span>السرعة تحسم الأفضلية.</span></div></article><article className="visual-tile"><img src="/assets/answer-reveal-atmosphere.webp" alt="مربعات الإجابات وهي تُكشف"/><div><b>٢. اكشف الإجابات</b><span>كل إجابة صحيحة تضيف إلى رصيد الجولة.</span></div></article><article className="visual-tile"><img src="/assets/round-victory-art.webp" alt="أجواء احتفال بعد حسم الجولة"/><div><b>٣. احذر الأخطاء</b><span>ثلاث محاولات خاطئة تفتح باب السرقة.</span></div></article></div></section>
      <section className="home-cta wrap"><div><span className="eyebrow">هل أنتم مستعدون؟</span><h2>اجمع فريقك وابدأ التحدي</h2></div><button className="button button-lime" onClick={() => setScreen("setup")}>ابدأ غرفة جديدة <ArrowLeft size={18}/></button></section>
    </>}

    {screen === "setup" && <section className="setup-screen wrap">
      <PageTitle label="إعدادات اللعبة" title="جهّزوا ساحة التحدي" back={() => setScreen("home")}/>
      <form onSubmit={startCreate} className="setup-grid">
        <div className="setup-main panel"><label className="field-label">اسم المضيف<input value={hostName} maxLength={24} onChange={(e) => setHostName(e.target.value)} placeholder="اكتب اسمك" required/></label><div className="team-name-fields"><label className="field-label">الفريق الأول<input value={teamNames.green} maxLength={20} onChange={(e) => setTeamNames({ ...teamNames, green: e.target.value })}/></label><label className="field-label">الفريق الثاني<input value={teamNames.blue} maxLength={20} onChange={(e) => setTeamNames({ ...teamNames, blue: e.target.value })}/></label></div>
          <div className="field-label">فئات اللعب <span className="subtle-copy">اختر فئة أو أكثر</span></div><p className="helper">لا يتوفر بنك أسئلة مدمج بعد؛ سيضيف المضيف سؤال الجولة يدوياً.</p><div className="category-grid">{gameCategories.map((item) => <button type="button" key={item.id} className={`category-tile ${selectedCategories.includes(item.id) ? "selected" : ""}`} onClick={() => toggleCategory(item.id)}><span className="category-check">{selectedCategories.includes(item.id) && <Check size={14}/>}</span><b>{item.label}</b><small>٠ سؤال متاح</small></button>)}</div>
          <div className="category-tools"><button type="button" className="text-link" onClick={() => setSelectedCategories(gameCategories.map((item) => item.id))}>اختيار الكل</button><button type="button" className="text-link" onClick={() => setSelectedCategories([])}>مسح الكل</button><button type="button" className="text-link" onClick={() => setSelectedCategories(gameCategories.slice(0, 4).map((item) => item.id))}>مفاجأة</button></div>
        </div>
        <aside className="setup-side"><div className="panel setting-block"><div className="panel-title">الجولات</div><div className="stepper"><button type="button" aria-label="تقليل الجولات" onClick={() => setRounds(Math.max(1, rounds - 1))}><X size={15}/></button><strong>{rounds}</strong><button type="button" aria-label="زيادة الجولات" onClick={() => setRounds(Math.min(12, rounds + 1))}><Plus size={16}/></button></div><div className="round-multipliers" dir="ltr">{Array.from({ length: rounds }, (_, index) => <button type="button" key={index} className={`multiplier m${multiplier}`} onClick={() => setMultiplier(multiplier % 3 + 1)}>×{multiplier}<small>جولة {index + 1}</small></button>)}</div><p className="helper">تسلسل المضاعف: <b dir="ltr">×1 → ×2 → ×3 → ×1</b></p></div>
          <div className="panel setting-block"><div className="panel-title">قواعد الجولة</div><label className="field-label compact">عدد الأخطاء المسموح<select value={allowedStrikes} onChange={(e) => setAllowedStrikes(Number(e.target.value))}><option value={3}>٣ أخطاء</option><option value={4}>٤ أخطاء</option><option value={5}>٥ أخطاء</option></select></label><div className="field-label compact">حد النقاط للفوز<select defaultValue="0"><option value="0">بدون حد</option><option value="150">١٥٠ نقطة</option><option value="300">٣٠٠ نقطة</option><option value="500">٥٠٠ نقطة</option></select></div></div>
          <button className="button button-lime button-wide" disabled={busy || !selectedCategories.length}>تابع إلى غرفة الانتظار <ArrowLeft size={18}/></button>
        </aside>
      </form>
    </section>}

    {screen === "join" && <section className="form-stage wrap"><PageTitle label="الانضمام إلى غرفة" title="مكانك في الفريق ينتظرك" back={() => setScreen("home")}/><form className="panel join-panel" onSubmit={submitJoin}><label className="field-label">رمز الغرفة<input value={code} maxLength={6} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="مثال: JLAEP6" autoComplete="off" required/></label><label className="field-label">اسم اللاعب<input value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="كيف نناديك؟" required/></label><div className="team-choice"><button type="button" className={`team-choice-button green ${team === "green" ? "selected" : ""}`} onClick={() => chooseTeam("green")}>الفريق الأول</button><button type="button" className={`team-choice-button blue ${team === "blue" ? "selected" : ""}`} onClick={() => chooseTeam("blue")}>الفريق الثاني</button></div><button className="button button-lime button-wide" disabled={busy}>انضم إلى الغرفة <UsersRound size={18}/></button><p className="helper">لا تحتاج إلى إنشاء حساب للعب.</p></form></section>}

    {screen === "room" && <section className="room-screen wrap">{!room ? <div className="panel loading-panel"><span className="loader-dot"/> جارٍ الاتصال بالغرفة…</div> : <>
      <PageTitle label={room.status === "lobby" ? "غرفة الانتظار" : "المباراة مباشرة"} title={room.status === "lobby" ? "اجتمع الفريقان" : "ساحة اللعب"} back={closeRoom}/>
      {room.status === "lobby" ? <><div className="invite-panel panel"><div><span className="eyebrow">رمز المشاركة</span><strong className="room-code" dir="ltr">{room.code}</strong><small>أرسل الرمز لأصدقائك للانضمام</small></div><div className="invite-actions"><button className="button button-cream" onClick={() => void copyCode()}><Copy size={17}/> نسخ الرمز</button><button className="button button-gold" onClick={() => void shareRoom()}><Share2 size={17}/> مشاركة الرابط</button></div></div>
        <div className="teams-lobby"><TeamPanel team="green" name={state?.teamNames.green || "الفريق الأخضر"} players={greenPlayers} currentId={session?.playerId}/><TeamPanel team="blue" name={state?.teamNames.blue || "الفريق الأزرق"} players={bluePlayers} currentId={session?.playerId}/></div>
        {!isHost && <div className="player-ready panel"><p>{playerInRoom?.ready ? "أنت مستعد، بانتظار المضيف." : "اختر فريقك وأعلن استعدادك."}</p><button className="button button-gold" onClick={() => void doPlayer("ready", { ready: !playerInRoom?.ready })}><Check size={17}/>{playerInRoom?.ready ? "إلغاء الاستعداد" : "أنا مستعد"}</button></div>}
        {isHost && <div className="lobby-start"><p>{greenPlayers.length && bluePlayers.length ? "الفريقان جاهزان لبدء التحدي." : "ينبغي وجود لاعب واحد على الأقل في كل فريق."}</p><button className="button button-lime" disabled={busy || !greenPlayers.length || !bluePlayers.length} onClick={startGame}><Play size={17}/> ابدأ اللعبة</button></div>}
      </> : <GameBoard room={room} session={session} isHost={isHost} hostQuestion={hostQuestion} question={question} setQuestion={setQuestion} category={category} setCategory={setCategory} answers={answers} setAnswers={setAnswers} onHost={doHost} onPlayer={doPlayer} busy={busy} stealAnswer={stealAnswer} setStealAnswer={setStealAnswer} wakeMessage={wakeMessage} onWake={() => void requestWakeLock()}/>}
      <ConnectionFoot status={connection}/>
    </>}</section>}

    {screen === "help" && <section className="form-stage wrap"><PageTitle label="طريقة اللعب" title="قواعد بسيطة، حماس كبير" back={() => setScreen("home")}/><div className="help-grid"><article className="panel help-step"><span>١</span><h3>اجتمعوا في غرفة</h3><p>أنشئ غرفة وشارك الرمز، ثم اختاروا فرقكم.</p></article><article className="panel help-step"><span>٢</span><h3>تنافسوا على الجرس</h3><p>اضغطوا الجرس لتسبقوا الفريق الآخر وتحصلوا على فرصة الإجابة.</p></article><article className="panel help-step"><span>٣</span><h3>اكشفوا الإجابات</h3><p>اجمعوا النقاط، واحذروا الأخطاء الثلاثة وفرصة سرقة النقاط.</p></article></div><div className="panel note-panel"><ShieldCheck size={20}/><p>المضيف يرى الإجابات الكاملة؛ أما بقية المشاركين فلا يرون إلا ما كُشف على اللوحة.</p></div></section>}

    <footer className="game-footer"><span>مين اللماح؟</span><span>العبوا بروح رياضية، واستمتعوا بالتحدي.</span><button className="text-link" onClick={() => setSound(!sound)}>{sound ? <Volume2 size={16}/> : <VolumeX size={16}/>} {sound ? "الصوت يعمل" : "الصوت مكتوم"}</button></footer>
  </main>
}

function PageTitle({ label, title, back }: { label: string; title: string; back: () => void }) {
  return <div className="page-title"><button className="back-button" onClick={back}><ChevronLeft size={18}/> رجوع</button><div><span className="eyebrow">{label}</span><h1>{title}</h1></div><div className="marquee-tag">مين اللماح؟</div></div>
}
function TeamPanel({ team, name, players, currentId }: { team: TeamId; name: string; players: { id: string; name: string; ready: boolean }[]; currentId?: string }) {
  return <article className={`team-panel ${team}`}><header><strong>{name}</strong><span>{players.length} لاعب</span></header><div className="player-list">{players.length ? players.map((player) => <div className="player-chip" key={player.id}><span className="player-avatar">{player.name.slice(0, 1)}</span><span>{player.name}{player.id === currentId && " (أنت)"}</span><small>{player.ready ? "مستعد" : "بانتظار"}</small></div>) : <div className="empty-team">لم ينضم أحد بعد…</div>}</div></article>
}
function GameBoard({ room, session, isHost, hostQuestion, question, setQuestion, category, setCategory, answers, setAnswers, onHost, onPlayer, busy, stealAnswer, setStealAnswer, wakeMessage, onWake }: any) {
  const state = room.public_state
  const me = state.players.find((player: any) => player.id === session?.playerId)
  const isMyBuzz = state.phase === "FACE_OFF" && state.buzzerOpen && !state.buzzWinner
  const editAnswer = (index: number, field: "text" | "points", value: string) => setAnswers((current: any[]) => current.map((answer, i) => i === index ? { ...answer, [field]: field === "points" ? Number(value) : value } : answer))
  return <div className="play-layout">
    <section className="live-board panel"><div className="match-bar"><span className="round-chip">الجولة {state.roundIndex + 1}</span><span className="round-chip aqua">{state.category || "السؤال التالي"}</span><span className="round-chip yellow">×{state.settings?.multiplier || 1}</span></div><div className="score-strip"><div className="score-box green"><b>{state.teamNames.green}</b><strong>{state.scores.green}</strong></div><span className="score-vs">VS</span><div className="score-box blue"><b>{state.teamNames.blue}</b><strong>{state.scores.blue}</strong></div></div>
      {state.questionVisibility === "visible" ? <div className="question-focus"><img src="/assets/buzzer-showdown-art.webp" alt="جرس المواجهة"/><div><small>السؤال الحالي</small><h2>{state.question}</h2></div></div> : <div className="question-hidden"><Bell size={24}/><b>المضيف يستعد لطرح السؤال</b><span>سيظهر السؤال للجميع عند إعلانه.</span></div>}
      <div className="board-meta"><div className="strike-row"><b>الأخطاء</b><span>{state.strikes} من {state.allowedStrikes}</span>{Array.from({ length: state.allowedStrikes }, (_, i) => <span className={`strike-mark ${i < state.strikes ? "used" : ""}`} key={i}>{i < state.strikes ? "×" : "•"}</span>)}</div><div className="pot-badge">نقاط الجولة <b>{state.roundPot}</b></div></div>
      <div className="answer-board">{Array.from({ length: state.questionVisibility === "visible" ? state.answerCount || 0 : 0 }, (_, index) => { const found = state.revealedAnswers.find((answer: any) => answer.index === index); return <div key={index} className={`answer-tile ${found ? "revealed" : ""}`}><span>{index + 1}</span><b>{found?.text || "إجابة مخفية"}</b><strong>{found?.points ?? "—"}</strong></div> })}</div>
      {state.phase === "FACE_OFF" && <div className="buzzer-area"><p>{state.buzzWinner ? `الدور الآن لـ ${state.buzzWinner.name} — ${state.buzzWinner.team === "green" ? state.teamNames.green : state.teamNames.blue}` : isMyBuzz ? "الجرس متاح — اضغط بسرعة!" : "بانتظار تفعيل الجرس"}</p>{!isHost && <button className={`buzzer-button ${isMyBuzz ? "available" : ""}`} disabled={!isMyBuzz || busy} onClick={() => void onPlayer("buzz")}><Bell size={30}/><span>{isMyBuzz ? "اضغط الجرس" : state.buzzWinner ? "سبقك اللاعب المنافس!" : "الجرس مغلق"}</span></button>}</div>}
      {state.phase === "STEAL" && <div className="steal-banner"><img src="/assets/answer-reveal-atmosphere.webp" alt="فرصة سرقة النقاط"/><div><strong>فرصة السرقة للفريق الآخر</strong><p>قدّموا إجابة واحدة للمضيف.</p></div></div>}
      {state.phase === "ROUND_COMPLETE" && <div className="round-result"><img src="/assets/round-victory-art.webp" alt="حُسمت الجولة"/><div><b>انتهت الجولة</b><p>{state.roundWinner === "green" ? state.teamNames.green : state.teamNames.blue} حسم الجولة.</p></div></div>}
    </section>
    {isHost && <aside className="host-console panel"><div className="host-title"><span className="eyebrow">لوحة المضيف</span><span className="host-lock"><ShieldCheck size={15}/> خاصة</span></div>
      {!hostQuestion ? <form className="host-question-form" onSubmit={(event: FormEvent) => { event.preventDefault(); const total = answers.reduce((sum: number, item: any) => sum + Number(item.points || 0), 0); if (!question.trim() || answers.some((item: any) => !item.text.trim()) || total !== 100) return; void onHost("start_question", { question: question.trim(), category, answers }) }}><h3>جهّز السؤال</h3><label className="field-label">الفئة<select value={category} onChange={(e) => setCategory(e.target.value)}>{gameCategories.filter((item) => Array.isArray(state.settings?.categories) && (state.settings.categories as string[]).includes(item.id)).map((item) => <option key={item.id} value={item.label}>{item.label}</option>)}</select></label><label className="field-label">نص السؤال<textarea value={question} onChange={(e) => setQuestion(e.target.value)} rows={3} placeholder="اكتب سؤالاً واضحاً ليس له جواب واحد…"/></label><div className="host-answer-list">{answers.map((answer: any, index: number) => <div className="answer-entry" key={index}><input aria-label={`الإجابة ${index + 1}`} value={answer.text} onChange={(e) => editAnswer(index, "text", e.target.value)} placeholder={`الإجابة ${index + 1}`}/><input aria-label="النقاط" type="number" value={answer.points} onChange={(e) => editAnswer(index, "points", e.target.value)} min={0} max={100}/></div>)}</div><p className="helper">مجموع النقاط المطلوب: ١٠٠. هذه الجولة تستخدم سؤال المضيف المخصص.</p><button className="button button-gold button-wide" disabled={busy}>احفظ السؤال <Check size={17}/></button></form> : <>
        <div className="host-private-question"><span>السؤال والإجابات الخاصة بك</span><b>{hostQuestion.question}</b><small>{hostQuestion.category}</small></div>
        {state.questionVisibility !== "visible" && <button className="button button-gold button-wide" onClick={() => void onHost("show_question")} disabled={busy}>إظهار السؤال للجميع <Play size={17}/></button>}
        {state.questionVisibility === "visible" && ["question_shown", "question_ready"].includes(state.phase) && <button className="button button-lime button-wide" onClick={() => void onHost("open_buzzer")} disabled={busy}><Bell size={18}/> فعّل الجرس</button>}
        {state.phase === "FACE_OFF" && <div className="host-actions"><button className="button button-cream" onClick={() => void onHost("play")} disabled={!state.buzzWinner || busy}>يلعب فريق الفائز</button><button className="button button-cream" onClick={() => void onHost("pass")} disabled={!state.buzzWinner || busy}>مرّر الجولة</button></div>}
        {state.phase === "PLAYING_BOARD" && <><h3>اكشف الإجابات</h3><div className="host-answer-list">{hostQuestion.answers.map((answer, index) => <button key={index} className={`host-reveal ${state.revealedAnswers.some((item: any) => item.index === index) ? "done" : ""}`} disabled={state.revealedAnswers.some((item: any) => item.index === index) || busy} onClick={() => void onHost("reveal", { index })}><span>{index + 1}. {answer.text}</span><b>{answer.points}</b></button>)}</div>{state.revealedAnswers.length === state.answerCount && <button className="button button-lime button-wide" onClick={() => void onHost("finish_round", { answer: "" })} disabled={busy}>حُسمت جميع الإجابات — أنهِ الجولة</button>}<button className="button button-error button-wide" onClick={() => void onHost("strike")} disabled={busy}><X size={18}/> إجابة غير موجودة</button></>}
        {state.phase === "STEAL" && <form className="steal-form" onSubmit={(event: FormEvent) => { event.preventDefault(); void onHost("finish_round", { answer: stealAnswer }) }}><label className="field-label">إجابة الفريق المنافس<input value={stealAnswer} onChange={(e) => setStealAnswer(e.target.value)} placeholder="اكتب إجابة السرقة"/></label><button className="button button-gold button-wide" disabled={busy}>احسم السرقة</button><button type="button" className="text-link" onClick={() => { setStealAnswer(""); void onHost("finish_round", { answer: "" }) }}>لم ينجحوا — للفريق المستحوذ</button></form>}
        {state.phase === "ROUND_COMPLETE" && <><p className="helper">حُسمت الجولة؛ استعدوا للسؤال التالي.</p><button className="button button-lime button-wide" onClick={() => void onHost("next_round")} disabled={busy}>الجولة التالية <ArrowLeft size={17}/></button></>}
        {state.status === "paused" && <button className="button button-lime button-wide" onClick={() => void onHost("resume")}>استئناف الإيقاف اليدوي</button>}
      </>}
      <button className="host-pause" onClick={() => void onHost("pause")} disabled={busy || state.status === "paused"}><Pause size={15}/> إيقاف مؤقت</button>{wakeMessage && <p className="wake-note">{wakeMessage}</p>}<button className="text-link" onClick={onWake}>حاول إبقاء الشاشة مفتوحة</button>
    </aside>}
    {!isHost && <aside className="player-status panel"><span className="eyebrow">حالة اللعب</span><h3>{me ? `أنت مع ${me.team === "green" ? state.teamNames.green : state.teamNames.blue}` : "مشاهدة المباراة"}</h3><p>{state.phase === "FACE_OFF" ? "المواجهة على الجرس" : state.phase === "STEAL" ? "فرصة السرقة للفريق الآخر" : state.phase === "ROUND_COMPLETE" ? "استعدوا للسؤال التالي" : "تابعوا الجولة مباشرة"}</p><div className="mini-score"><span>{state.teamNames.green}</span><b>{state.scores.green}</b><span>{state.teamNames.blue}</span><b>{state.scores.blue}</b></div>{state.phase === "FACE_OFF" && !isMyBuzz && <p className="helper">اضغط الجرس عندما يفتحه المضيف.</p>}</aside>}
  </div>
}
function ConnectionFoot({ status }: { status: string }) { return <div className="connection-foot"><Wifi size={15}/>{status === "connected" ? "متصل" : status === "connecting" ? "جارٍ الاتصال" : "تعذّر الاتصال؛ جارٍ إعادة المحاولة"}</div> }
