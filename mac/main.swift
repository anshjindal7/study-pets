// StudyPup — two pixel dogs that live on your screen. Studying feeds them.
//
// The dogs themselves (art + behaviour) are the web files in Resources/web,
// shown in a transparent always-on-top strip above the Dock. This file is the
// native side: study tracking, saving progress, the menu bar and clicks.

import AppKit
import WebKit
import Carbon

// MARK: - Saved state

struct PetState: Codable {
    var names: [String] = ["Cooper", "Casper"]          // corgi, golden
    var food: Double = 80                              // 0...100, studying fills it
    var happiness: Double = 80
    var lastUpdate = Date()
    var dailyGoalMinutes = 60
    var todayKey = PetState.dayKey(Date())
    var todayStudySeconds: Double = 0
    var totalStudySeconds: Double = 0
    var streak = 0
    var lastGoalDay: String? = nil
    var distractingApps: [String] = ["Discord", "Steam", "Messages", "WhatsApp", "Telegram", "Music",
                                     "Spotify", "TV", "Netflix", "Photo Booth", "Chess"]
    var scale: Double = 2.5
    var muted = false

    enum CodingKeys: String, CodingKey {
        case names, food, happiness, lastUpdate, dailyGoalMinutes, todayKey, todayStudySeconds
        case totalStudySeconds, streak, lastGoalDay, distractingApps, scale, muted
    }

    init() {}

    // Every field is optional on load so adding new settings never wipes progress.
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        let d = PetState()
        names = try c.decodeIfPresent([String].self, forKey: .names) ?? d.names
        food = try c.decodeIfPresent(Double.self, forKey: .food) ?? d.food
        happiness = try c.decodeIfPresent(Double.self, forKey: .happiness) ?? d.happiness
        lastUpdate = try c.decodeIfPresent(Date.self, forKey: .lastUpdate) ?? d.lastUpdate
        dailyGoalMinutes = try c.decodeIfPresent(Int.self, forKey: .dailyGoalMinutes) ?? d.dailyGoalMinutes
        todayKey = try c.decodeIfPresent(String.self, forKey: .todayKey) ?? d.todayKey
        todayStudySeconds = try c.decodeIfPresent(Double.self, forKey: .todayStudySeconds) ?? 0
        totalStudySeconds = try c.decodeIfPresent(Double.self, forKey: .totalStudySeconds) ?? 0
        streak = try c.decodeIfPresent(Int.self, forKey: .streak) ?? 0
        lastGoalDay = try c.decodeIfPresent(String.self, forKey: .lastGoalDay)
        distractingApps = try c.decodeIfPresent([String].self, forKey: .distractingApps) ?? d.distractingApps
        scale = try c.decodeIfPresent(Double.self, forKey: .scale) ?? d.scale
        muted = try c.decodeIfPresent(Bool.self, forKey: .muted) ?? false
        if names.count < 2 { names = d.names }
    }

    static func dayKey(_ date: Date) -> String {
        let f = DateFormatter()
        f.dateFormat = "yyyy-MM-dd"
        return f.string(from: date)
    }
}

enum Store {
    static var url: URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("StudyPup/state.json")
    }
    static func load() -> PetState {
        guard let data = try? Data(contentsOf: url),
              let s = try? JSONDecoder().decode(PetState.self, from: data) else { return PetState() }
        return s
    }
    static func save(_ s: PetState) {
        try? FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        if let data = try? JSONEncoder().encode(s) { try? data.write(to: url, options: .atomic) }
    }
}

// MARK: - Study session

enum SessionStatus { case active, away, distracted }

struct Session {
    var planned: Double?            // seconds, nil = until you stop it
    var active: Double = 0          // seconds actually studied
    var foodGained: Double = 0
    var status: SessionStatus = .active
    var lastBark = Date.distantPast
    var awaySince: Date? = nil
}

// Seconds since the last keyboard / mouse input (no special permission needed).
func idleSeconds() -> Double {
    let types: [CGEventType] = [.mouseMoved, .keyDown, .leftMouseDown, .rightMouseDown, .scrollWheel]
    return types.map { CGEventSource.secondsSinceLastEventType(.combinedSessionState, eventType: $0) }.min() ?? 0
}

func jsString(_ s: String) -> String {
    let data = try! JSONSerialization.data(withJSONObject: [s])
    let arr = String(data: data, encoding: .utf8)!
    return String(arr.dropFirst().dropLast())
}

// WKUserContentController keeps a strong reference to its handler; this breaks the cycle.
final class WeakHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?
    init(_ t: WKScriptMessageHandler) { target = t }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        target?.userContentController(c, didReceive: m)
    }
}

// MARK: - App

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate, WKScriptMessageHandler, NSMenuDelegate {
    var state = Store.load()
    var session: Session?
    var panel: NSPanel!
    var web: WKWebView!
    var statusItem: NSStatusItem!
    var dogRects: [CGRect] = []
    var timers: [Timer] = []
    var ticks = 0
    var nextNag = Date().addingTimeInterval(Double.random(in: 600...1200))
    var lastPetBoost = Date.distantPast
    var userAway = false
    var pressing = false                                          // a dog is being clicked or dragged
    var hidden = false
    var hiddenUntil: Date?
    var distractedSince: Date?                                    // outside a session: when a distracting app came to front
    var distractedApp = ""
    var lastIdleNudge = Date.distantPast
    let bedHour = 22, wakeHour = 6                                // they sleep from 10 pm to 6 am
    var isNight: Bool { let h = Calendar.current.component(.hour, from: Date()); return h >= bedHour || h < wakeHour }
    var hotKeyRef: EventHotKeyRef?
    var fullScreen = false                                        // another app is full screen: sit at the very bottom

    let foodDecayPerHour = 4.2                                     // full -> empty in ~a day
    var foodPerMinute: Double { 110.0 / Double(max(15, state.dailyGoalMinutes)) }  // meeting your goal fills them

    // MARK: launch

    func applicationDidFinishLaunching(_ n: Notification) {
        NSApp.setActivationPolicy(.accessory)
        let gapHours = Date().timeIntervalSince(state.lastUpdate) / 3600
        applyDecay()
        rollDayIfNeeded()
        makePanel()
        makeStatusItem()

        let fast = Timer(timeInterval: 1.0 / 30, repeats: true) { _ in MainActor.assumeIsolated { self.updateClickThrough() } }
        let slow = Timer(timeInterval: 1, repeats: true) { _ in MainActor.assumeIsolated { self.tick() } }
        for t in [fast, slow] { RunLoop.main.add(t, forMode: .common); timers.append(t) }

        // Local monitors run on the main thread. Only plain values cross into the main actor.
        NSEvent.addLocalMonitorForEvents(matching: [.leftMouseDown, .leftMouseDragged, .leftMouseUp, .rightMouseDown]) { e in
            let type = e.type, point = e.locationInWindow, number = e.windowNumber
            let handled = MainActor.assumeIsolated { self.handleMouse(type, at: point, windowNumber: number) }
            return handled ? nil : e
        }
        registerHotKey()
        NSWorkspace.shared.notificationCenter.addObserver(forName: NSWorkspace.activeSpaceDidChangeNotification, object: nil, queue: .main) { _ in
            MainActor.assumeIsolated { self.checkFullScreen() }
        }
        NotificationCenter.default.addObserver(forName: NSApplication.didChangeScreenParametersNotification, object: nil, queue: .main) { _ in
            MainActor.assumeIsolated { self.placePanel(); self.initScene() }
        }

        // Debug: STUDYPUP_SNAPSHOT=/path/out.png saves what the dog window shows, then quits.
        if let path = ProcessInfo.processInfo.environment["STUDYPUP_SNAPSHOT"] {
            DispatchQueue.main.asyncAfter(deadline: .now() + 7) { self.debugSnapshot(path) }
        }

        DispatchQueue.main.asyncAfter(deadline: .now() + 2.5) {
            if gapHours > 6 {
                self.say(self.state.food < 25 ? "we missed you… 🥺" : "you're back!! 🐾", nil, 5)
            } else {
                self.say("hi! 🐾", 0, 3)
            }
        }
    }

    func debugSnapshot(_ path: String) {
        web.takeSnapshot(with: nil) { img, _ in
            MainActor.assumeIsolated {
                if let tiff = img?.tiffRepresentation, let rep = NSBitmapImageRep(data: tiff),
                   let png = rep.representation(using: .png, properties: [:]) {
                    try? png.write(to: URL(fileURLWithPath: path))
                }
                self.web.evaluateJavaScript("JSON.stringify({status: scene && scene.status(), rects: scene && scene.hitRects(), w: innerWidth, h: innerHeight, dpr: devicePixelRatio})") { r, e in
                    MainActor.assumeIsolated {
                        let info = "panel=\(self.panel.frame) screen=\(NSScreen.main?.visibleFrame ?? .zero)\n\(r ?? e.map { "\($0)" } ?? "nil")\n"
                        try? info.write(toFile: path + ".txt", atomically: true, encoding: .utf8)
                        NSApp.terminate(nil)
                    }
                }
            }
        }
    }

    func applicationWillTerminate(_ n: Notification) {
        applyDecay()
        Store.save(state)
    }

    // MARK: window

    func panelFrame() -> NSRect {
        let screen = NSScreen.main ?? NSScreen.screens[0]
        let vf = screen.visibleFrame
        let height = CGFloat((36 + 18) * state.scale)               // dogs + room for speech bubbles
        // Normally they stand on the Dock; when an app is full screen the Dock is gone, so they drop to the bottom edge.
        let y = fullScreen ? screen.frame.minY : vf.minY
        return NSRect(x: vf.minX, y: y, width: vf.width, height: height)
    }

    // True when another app's window covers the whole screen (a full-screen app, video or game).
    // Reads only window sizes, which needs no Screen Recording permission.
    func frontIsFullScreen() -> Bool {
        let screen = NSScreen.main ?? NSScreen.screens[0]
        // On MacBooks with a notch, full-screen apps sit below it, so they're shorter than the screen by the notch height.
        let size = screen.frame.size, notch = screen.safeAreaInsets.top, me = ProcessInfo.processInfo.processIdentifier
        guard let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] else { return false }
        return list.contains { w in
            guard (w[kCGWindowLayer as String] as? Int) == 0, (w[kCGWindowOwnerPID as String] as? Int32) != me,
                  let b = w[kCGWindowBounds as String] as? NSDictionary, let r = CGRect(dictionaryRepresentation: b as CFDictionary) else { return false }
            return r.width >= size.width && r.height >= size.height - notch - 1
        }
    }

    func checkFullScreen() {
        let now = frontIsFullScreen()
        guard now != fullScreen else { return }
        fullScreen = now
        panel.setFrame(panelFrame(), display: true, animate: true)
    }

    func makePanel() {
        panel = NSPanel(contentRect: panelFrame(), styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        panel.isOpaque = false
        panel.backgroundColor = .clear
        panel.hasShadow = false
        panel.level = .floating
        panel.hidesOnDeactivate = false
        panel.ignoresMouseEvents = true
        panel.collectionBehavior = [.canJoinAllSpaces, .stationary, .fullScreenAuxiliary, .ignoresCycle]

        let config = WKWebViewConfiguration()
        config.userContentController.add(WeakHandler(self), name: "pup")
        web = WKWebView(frame: NSRect(origin: .zero, size: panel.frame.size), configuration: config)
        web.setValue(false, forKey: "drawsBackground")
        web.underPageBackgroundColor = .clear
        web.autoresizingMask = [.width, .height]
        panel.contentView = web

        let dir = Bundle.main.resourceURL!.appendingPathComponent("web")
        web.loadFileURL(dir.appendingPathComponent("app.html"), allowingReadAccessTo: dir)
        panel.orderFrontRegardless()
    }

    func placePanel() { panel.setFrame(panelFrame(), display: true) }

    func js(_ code: String) { web?.evaluateJavaScript(code, completionHandler: nil) }

    func initScene() {
        let mode = session != nil ? "'study'" : "null"
        js("pup.init({scale:\(state.scale),names:{corgi:\(jsString(state.names[0])),golden:\(jsString(state.names[1]))},hunger:\(Int(state.food)),happiness:\(Int(state.happiness)),mode:\(mode)})")
        js("pup.setNight(\(isNight))")
        if hidden { js("pup.pause()") }
    }

    func say(_ text: String, _ dog: Int?, _ secs: Double = 4) {
        js("pup.say(\(jsString(text)),\(dog.map(String.init) ?? "null"),\(secs))")
    }

    func sound(_ name: String) { if !state.muted { NSSound(named: NSSound.Name(name))?.play() } }

    // Clicks pass through the strip except where a dog is standing.
    func updateClickThrough() {
        guard let panel else { return }
        let m = NSEvent.mouseLocation, f = panel.frame
        let p = CGPoint(x: m.x - f.minX, y: f.maxY - m.y)
        if pressing && NSEvent.pressedMouseButtons & 1 == 0 {      // the mouse-up went somewhere else: let go anyway
            pressing = false
            js("pup.release()")
        }
        let overDog = pressing || (f.contains(m) && dogRects.contains { $0.insetBy(dx: -2, dy: -2).contains(p) })
        if panel.ignoresMouseEvents == overDog { panel.ignoresMouseEvents = !overDog }
    }

    // Left click pets a dog; press and drag carries it out of your way. Right click opens the menu.
    func handleMouse(_ type: NSEvent.EventType, at p: NSPoint, windowNumber: Int) -> Bool {
        guard let panel, windowNumber == panel.windowNumber else { return false }
        let x = p.x, y = panel.frame.height - p.y
        switch type {
        case .rightMouseDown:
            let menu = NSMenu(); menu.delegate = self; menu.autoenablesItems = false
            menu.popUp(positioning: nil, at: p, in: web)
        case .leftMouseDown:
            if pressing { js("pup.release()") }
            pressing = true
            js("pup.press(\(x),\(y))")
        case .leftMouseDragged:
            guard pressing else { return false }
            js("pup.move(\(x),\(y))")
        case .leftMouseUp:
            guard pressing else { return false }
            pressing = false
            js("pup.release()")
        default: return false
        }
        return true
    }

    // MARK: hiding

    func setHidden(_ h: Bool, for minutes: Int? = nil) {
        hidden = h
        hiddenUntil = h ? minutes.map { Date().addingTimeInterval(Double($0 * 60)) } : nil
        if h {
            pressing = false
            js("pup.pause()")
            panel.orderOut(nil)
        } else {
            panel.orderFrontRegardless()
            js("pup.resume()")
            say(["we're back! 🐾", "peekaboo!", "missed you"].randomElement()!, nil, 3)
        }
        refreshTitle()
    }

    @objc func toggleHidden() { setHidden(!hidden) }
    @objc func hideFor(_ sender: NSMenuItem) { setHidden(true, for: sender.representedObject as? Int ?? 30) }

    // ⌃⌥P shows or hides the dogs from any app.
    func registerHotKey() {
        var spec = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
        InstallEventHandler(GetApplicationEventTarget(), { _, _, _ in
            DispatchQueue.main.async { MainActor.assumeIsolated { (NSApp.delegate as? AppDelegate)?.toggleHidden() } }
            return noErr
        }, 1, &spec, nil, nil)
        let id = EventHotKeyID(signature: OSType(0x50555050), id: 1)   // 'PUPP'
        RegisterEventHotKey(UInt32(kVK_ANSI_P), UInt32(controlKey | optionKey), id, GetApplicationEventTarget(), 0, &hotKeyRef)
    }

    // MARK: messages from the page

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard let body = m.body as? [String: Any] else { return }
        if body["ready"] != nil { initScene() }
        if let rects = body["rects"] as? [[Double]] {
            dogRects = rects.filter { $0.count == 4 }.map { CGRect(x: $0[0], y: $0[1], width: $0[2], height: $0[3]) }
        }
        if body["moved"] != nil { sound("Bottle") }
        if body["petted"] != nil {
            sound("Pop")
            if Date().timeIntervalSince(lastPetBoost) > 4 {
                state.happiness = min(100, state.happiness + 3)
                lastPetBoost = Date()
            }
        }
    }

    // MARK: the clock

    func applyDecay() {
        let now = Date()
        let hours = now.timeIntervalSince(state.lastUpdate) / 3600
        guard hours > 0 else { return }
        state.food = max(0, state.food - hours * foodDecayPerHour)
        var sad = 2.5
        if state.food < 30 { sad += 3 }
        if state.food == 0 { sad += 3 }
        state.happiness = max(0, state.happiness - hours * sad)
        state.lastUpdate = now
    }

    func rollDayIfNeeded() {
        let today = PetState.dayKey(Date())
        guard today != state.todayKey else { return }
        let yesterday = PetState.dayKey(Date().addingTimeInterval(-86400))
        if state.lastGoalDay != yesterday && state.lastGoalDay != today { state.streak = 0 }
        state.todayKey = today
        state.todayStudySeconds = 0
    }

    func tick() {
        ticks += 1
        checkFullScreen()
        if hidden, let until = hiddenUntil, Date() >= until { setHidden(false) }
        applyDecay()
        rollDayIfNeeded()
        let idle = idleSeconds()

        if var s = session {
            let app = NSWorkspace.shared.frontmostApplication?.localizedName ?? ""
            let distracted = state.distractingApps.contains { $0.caseInsensitiveCompare(app) == .orderedSame }
            let status: SessionStatus = idle > 120 ? .away : distracted ? .distracted : .active
            if status != s.status {
                switch status {
                case .away: say("you there? 👀", nil, 6); js("pup.setMode('normal')"); s.awaySince = Date()
                case .distracted: say("hey! \(app) isn't studying 😤", Int.random(in: 0...1), 5); sound("Funk"); s.lastBark = Date(); js("pup.setMode('normal')")
                case .active: say("yay, back to work! 📚", nil, 3); js("pup.setMode('study')"); s.awaySince = nil
                }
                s.status = status
            }
            if status == .distracted && Date().timeIntervalSince(s.lastBark) > 60 {
                say("we're watching 👀 close \(app)!", Int.random(in: 0...1), 4); s.lastBark = Date()
            }
            if status == .active {
                s.active += 1
                let gain = foodPerMinute / 60
                let before = state.food
                state.food = min(100, state.food + gain)
                s.foodGained += state.food - before
                state.happiness = min(100, state.happiness + 0.5 / 60)
                let wasBelowGoal = state.todayStudySeconds < Double(state.dailyGoalMinutes * 60)
                state.todayStudySeconds += 1
                state.totalStudySeconds += 1
                if wasBelowGoal && state.todayStudySeconds >= Double(state.dailyGoalMinutes * 60) { goalReached() }
            }
            session = s
            if let planned = s.planned, s.active >= planned { finishSession(completed: true) }
            else if let since = s.awaySince, Date().timeIntervalSince(since) > 30 * 60 { finishSession(completed: false) }
        } else {
            // Outside a session a distracting app gets a nudge (it doesn't cost food).
            let app = NSWorkspace.shared.frontmostApplication?.localizedName ?? ""
            let distracted = state.distractingApps.contains { $0.caseInsensitiveCompare(app) == .orderedSame }
            if !distracted { distractedSince = nil }
            else if app != distractedApp || distractedSince == nil { distractedSince = Date(); distractedApp = app }
            if let since = distractedSince, !hidden, !isNight, Date().timeIntervalSince(since) > 8,
               Date().timeIntervalSince(lastIdleNudge) > 180 {
                let d = Int.random(in: 0...1)
                say(["\(app) again? 👀 study with us?", "psst… \(app) won't feed us 🍖", "is this studying? 🤨"].randomElement()!, d, 5)
                js("pup.setMode('hungry')")
                sound("Funk")
                lastIdleNudge = Date()
            }
            // Dogs nap when you're away and greet you when you come back.
            if !userAway && idle > 300 { userAway = true }
            else if userAway && idle < 3 {
                userAway = false
                if !isNight { say(state.food < 40 ? "you're back! study with us? 🥺" : "you're back! 🐾", nil, 4) }
            }
            if !userAway && !hidden && !isNight && Date() > nextNag {
                nag()
                nextNag = Date().addingTimeInterval(Double.random(in: 1200...2100))
            }
        }

        if ticks % 5 == 0 { js("pup.setNight(\(isNight))") }
        if ticks % 5 == 0 { js("pup.setHunger(\(Int(state.food)),\(Int(state.happiness)))") }
        if ticks % 30 == 0 { Store.save(state) }
        refreshTitle()
    }

    func nag() {
        let hour = Calendar.current.component(.hour, from: Date())
        var lines: [String]
        switch state.food {
        case ..<15: lines = ["so… hungry… 🥺", "please study with us 🍖", "our tummies hurt…"]
        case ..<40: lines = ["we're getting hungry… 🍖", "study = snacks 👀", "a quick 25 min session? 🥺"]
        default: lines = ["let's study! 📚", "you're doing great 🐾", "pet us? 🥺👉👈"]
        }
        if state.happiness < 35 { lines += ["we miss you… pet us? 🥺", "play with us? 😔", "a little study together? 🥺"] }
        if state.todayStudySeconds == 0 && hour >= 17 { lines.append("we haven't studied today 😟") }
        let left = state.dailyGoalMinutes - Int(state.todayStudySeconds / 60)
        if left > 0 && state.todayStudySeconds > 0 { lines.append("\(left) min left today!") }
        say(lines.randomElement()!, Int.random(in: 0...1), 5)
        if state.food < 15 { sound("Morse") }
    }

    func goalReached() {
        let today = PetState.dayKey(Date()), yesterday = PetState.dayKey(Date().addingTimeInterval(-86400))
        state.streak = state.lastGoalDay == yesterday ? state.streak + 1 : (state.lastGoalDay == today ? state.streak : 1)
        state.lastGoalDay = today
        state.happiness = min(100, state.happiness + 15)
        say("daily goal done!! 🎉 \(state.streak) day streak", nil, 6)
        sound("Hero")
    }

    // MARK: sessions

    func startSession(minutes: Int?) {
        session = Session(planned: minutes.map { Double($0 * 60) })
        userAway = false
        js("pup.setMode('study')")
        say(minutes.map { "let's go! \($0) min 📚" } ?? "study time! 📚", nil, 4)
        sound("Pop")
        refreshTitle()
    }

    func finishSession(completed: Bool) {
        guard let s = session else { return }
        session = nil
        if s.active >= 60 {
            if completed { state.happiness = min(100, state.happiness + 8) }
            js("pup.setMode('fed')")
            say("yum! +\(Int(s.foodGained.rounded()))% 🍖 \(Int(s.active / 60)) min", nil, 6)
            sound("Glass")
        } else {
            js("pup.setMode('normal')")
            say("aw, okay", nil, 3)
        }
        Store.save(state)
        refreshTitle()
    }

    // MARK: menu bar

    func makeStatusItem() {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        let menu = NSMenu(); menu.delegate = self; menu.autoenablesItems = false
        statusItem.menu = menu
        refreshTitle()
    }

    func timeString(_ secs: Double) -> String {
        let s = Int(max(0, secs)); return String(format: "%d:%02d", s / 60, s % 60)
    }

    func refreshTitle() {
        let title: String
        if let s = session {
            let t = s.planned.map { timeString($0 - s.active) } ?? timeString(s.active)
            title = (s.status == .active ? "📚 " : "⏸ ") + t
        } else {
            title = (hidden ? "💤 " : state.food < 25 ? "🥺 " : "🐾 ") + "\(Int(state.food.rounded()))%"
        }
        statusItem?.button?.title = title
    }

    func bar(_ v: Double) -> String {
        let n = Int((v / 10).rounded())
        return String(repeating: "▰", count: n) + String(repeating: "▱", count: 10 - n)
    }

    func menuNeedsUpdate(_ menu: NSMenu) {
        menu.removeAllItems()
        let mono = NSFont.monospacedSystemFont(ofSize: 12, weight: .regular)
        func info(_ s: String) {
            let i = NSMenuItem(title: s, action: nil, keyEquivalent: "")
            i.attributedTitle = NSAttributedString(string: s, attributes: [.font: mono]); i.isEnabled = false
            menu.addItem(i)
        }
        func item(_ t: String, _ sel: Selector, _ obj: Any? = nil, on: Bool = false, to m: NSMenu? = nil) {
            let i = NSMenuItem(title: t, action: sel, keyEquivalent: "")
            i.target = self; i.representedObject = obj; i.state = on ? .on : .off
            (m ?? menu).addItem(i)
        }
        let mood = state.food < 15 ? "starving 🥺" : state.food < 40 ? "hungry 🍖" : state.happiness < 35 ? "lonely 😔" : "happy 😊"
        info("\(state.names[0]) & \(state.names[1]) — \(isNight && session == nil ? "asleep 😴 until \(wakeHour) am" : mood)")
        info("Food      \(bar(state.food)) \(Int(state.food.rounded()))%")
        info("Happiness \(bar(state.happiness)) \(Int(state.happiness.rounded()))%")
        info("Today     \(Int(state.todayStudySeconds / 60)) / \(state.dailyGoalMinutes) min")
        info("Streak    🔥 \(state.streak) day\(state.streak == 1 ? "" : "s")")
        menu.addItem(.separator())
        if let s = session {
            let st = s.status == .active ? "studying" : s.status == .away ? "paused (away)" : "paused (distracted)"
            info("Session   \(timeString(s.active)) · \(st)")
            item("End session", #selector(endSession))
        } else {
            for m in [25, 50, 90] { item("Study \(m) min", #selector(startStudy(_:)), m) }
            item("Study (no timer)", #selector(startStudy(_:)), 0)
        }
        menu.addItem(.separator())
        if hidden {
            let left = hiddenUntil.map { " (back in \(max(1, Int($0.timeIntervalSinceNow / 60))) min)" } ?? ""
            item("Show dogs" + left, #selector(toggleHidden))
        } else {
            item("Hide dogs", #selector(toggleHidden))
            item("Hide for 30 min", #selector(hideFor(_:)), 30)
            item("Hide for 1 hour", #selector(hideFor(_:)), 60)
        }
        info("⌃⌥P hides or shows · drag a dog to move it")
        menu.addItem(.separator())
        let goal = NSMenu()
        for g in [30, 45, 60, 90, 120, 180] { item("\(g) min", #selector(setGoal(_:)), g, on: g == state.dailyGoalMinutes, to: goal) }
        let gi = NSMenuItem(title: "Daily goal", action: nil, keyEquivalent: ""); gi.submenu = goal; menu.addItem(gi)
        let size = NSMenu()
        for (label, v) in [("Small", 2.0), ("Medium", 2.5), ("Large", 3.5)] { item(label, #selector(setSize(_:)), v, on: v == state.scale, to: size) }
        let si = NSMenuItem(title: "Dog size", action: nil, keyEquivalent: ""); si.submenu = size; menu.addItem(si)
        item("Distracting apps…", #selector(editApps))
        item("Rename dogs…", #selector(rename))
        item("Mute sounds", #selector(toggleMute), on: state.muted)
        item("Open at login", #selector(toggleLogin), on: FileManager.default.fileExists(atPath: launchAgentURL.path))
        menu.addItem(.separator())
        item("Quit StudyPup", #selector(quit))
    }

    @objc func startStudy(_ sender: NSMenuItem) {
        let m = sender.representedObject as? Int ?? 0
        startSession(minutes: m == 0 ? nil : m)
    }
    @objc func endSession() { finishSession(completed: false) }
    @objc func setGoal(_ sender: NSMenuItem) { state.dailyGoalMinutes = sender.representedObject as? Int ?? 60; Store.save(state) }
    @objc func setSize(_ sender: NSMenuItem) {
        state.scale = sender.representedObject as? Double ?? 2.5
        Store.save(state); placePanel(); initScene()
    }
    @objc func toggleMute() { state.muted.toggle(); Store.save(state) }
    @objc func quit() { NSApp.terminate(nil) }

    func ask(_ title: String, _ info: String, fields: [String]) -> [String]? {
        NSApp.activate(ignoringOtherApps: true)
        let alert = NSAlert()
        alert.messageText = title; alert.informativeText = info
        alert.addButton(withTitle: "Save"); alert.addButton(withTitle: "Cancel")
        let stack = NSStackView(); stack.orientation = .vertical; stack.spacing = 8
        let inputs = fields.map { v -> NSTextField in let f = NSTextField(string: v); f.frame.size.width = 280; stack.addArrangedSubview(f); return f }
        stack.frame = NSRect(x: 0, y: 0, width: 280, height: CGFloat(fields.count) * 30)
        alert.accessoryView = stack
        return alert.runModal() == .alertFirstButtonReturn ? inputs.map { $0.stringValue } : nil
    }

    @objc func rename() {
        guard let r = ask("Rename your dogs", "The corgi first, then the golden retriever.", fields: state.names) else { return }
        let names = r.map { $0.trimmingCharacters(in: .whitespaces) }
        state.names = [names[0].isEmpty ? "Cooper" : names[0], names[1].isEmpty ? "Casper" : names[1]]
        Store.save(state); initScene()
    }

    @objc func editApps() {
        guard let r = ask("Distracting apps", "While you study, the dogs get upset if one of these apps is in front. Separate names with commas.",
                          fields: [state.distractingApps.joined(separator: ", ")]) else { return }
        state.distractingApps = r[0].split(separator: ",").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
        Store.save(state)
    }

    // A LaunchAgent that opens the app when you log in.
    var launchAgentURL: URL {
        FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/LaunchAgents/com.studypup.app.plist")
    }
    @objc func toggleLogin() {
        let url = launchAgentURL
        if FileManager.default.fileExists(atPath: url.path) { try? FileManager.default.removeItem(at: url); return }
        let plist: [String: Any] = ["Label": "com.studypup.app", "ProgramArguments": ["/usr/bin/open", Bundle.main.bundlePath], "RunAtLoad": true]
        try? FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        if let data = try? PropertyListSerialization.data(fromPropertyList: plist, format: .xml, options: 0) { try? data.write(to: url) }
    }
}

MainActor.assumeIsolated {
    let app = NSApplication.shared
    let delegate = AppDelegate()
    app.delegate = delegate
    withExtendedLifetime(delegate) { app.run() }
}
