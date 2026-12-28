export namespace assets {
	
	export class CardBack {
	    kind: string;
	    image: string;
	
	    static createFrom(source: any = {}) {
	        return new CardBack(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.kind = source["kind"];
	        this.image = source["image"];
	    }
	}
	export class DiceSkin {
	    id: string;
	    name: string;
	    set: string;
	    image: string;
	
	    static createFrom(source: any = {}) {
	        return new DiceSkin(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	        this.set = source["set"];
	        this.image = source["image"];
	    }
	}
	export class Fonts {
	    title: string;
	    body: string;
	    cyrillic: string;
	
	    static createFrom(source: any = {}) {
	        return new Fonts(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.title = source["title"];
	        this.body = source["body"];
	        this.cyrillic = source["cyrillic"];
	    }
	}
	export class Icons {
	    coin: string;
	    sword: string;
	    banner: string;
	    sky: string[];
	
	    static createFrom(source: any = {}) {
	        return new Icons(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.coin = source["coin"];
	        this.sword = source["sword"];
	        this.banner = source["banner"];
	        this.sky = source["sky"];
	    }
	}
	export class MatInfo {
	    id: string;
	    name: string;
	    image: string;
	
	    static createFrom(source: any = {}) {
	        return new MatInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	        this.image = source["image"];
	    }
	}
	export class Sounds {
	    attackHit: string[];
	    effectCast: string[];
	    effectImpact: string[];
	    diceRoll: string[];
	    lootDraw: string[];
	    playerDied: string[];
	    treasureGain: string[];
	    soulGain: string[];
	    attackHit2: string[];
	    attackHit3: string[];
	    lootLand: string[];
	    lootDrawOther: string[];
	    dragBed: string[];
	    dragAir: string[];
	    turnStart: string[];
	    cardPlayOther: string[];
	    endTurnCue: string[];
	    timerTick: string[];
	    timerLast: string[];
	    choiceDeal: string[];
	    choicePick: string[];
	    cardGrab: string[];
	    aimCancel: string[];
	    playRefused: string[];
	    historyHover: string[];
	    choiceUnpick: string[];
	    choiceConfirm: string[];
	
	    static createFrom(source: any = {}) {
	        return new Sounds(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.attackHit = source["attackHit"];
	        this.effectCast = source["effectCast"];
	        this.effectImpact = source["effectImpact"];
	        this.diceRoll = source["diceRoll"];
	        this.lootDraw = source["lootDraw"];
	        this.playerDied = source["playerDied"];
	        this.treasureGain = source["treasureGain"];
	        this.soulGain = source["soulGain"];
	        this.attackHit2 = source["attackHit2"];
	        this.attackHit3 = source["attackHit3"];
	        this.lootLand = source["lootLand"];
	        this.lootDrawOther = source["lootDrawOther"];
	        this.dragBed = source["dragBed"];
	        this.dragAir = source["dragAir"];
	        this.turnStart = source["turnStart"];
	        this.cardPlayOther = source["cardPlayOther"];
	        this.endTurnCue = source["endTurnCue"];
	        this.timerTick = source["timerTick"];
	        this.timerLast = source["timerLast"];
	        this.choiceDeal = source["choiceDeal"];
	        this.choicePick = source["choicePick"];
	        this.cardGrab = source["cardGrab"];
	        this.aimCancel = source["aimCancel"];
	        this.playRefused = source["playRefused"];
	        this.historyHover = source["historyHover"];
	        this.choiceUnpick = source["choiceUnpick"];
	        this.choiceConfirm = source["choiceConfirm"];
	    }
	}

}

export namespace carddb {
	
	export class Footnote {
	    title: string;
	    text: string;
	
	    static createFrom(source: any = {}) {
	        return new Footnote(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.title = source["title"];
	        this.text = source["text"];
	    }
	}
	export class Reward {
	    count: string;
	    kind: string;
	
	    static createFrom(source: any = {}) {
	        return new Reward(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.count = source["count"];
	        this.kind = source["kind"];
	    }
	}
	export class Stat {
	    name: string;
	    value: string;
	
	    static createFrom(source: any = {}) {
	        return new Stat(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.value = source["value"];
	    }
	}

}

export namespace cardinfo {
	
	export class Text {
	    effects: string[];
	    footnotes: carddb.Footnote[];
	
	    static createFrom(source: any = {}) {
	        return new Text(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.effects = source["effects"];
	        this.footnotes = this.convertValues(source["footnotes"], carddb.Footnote);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class CardInfo {
	    ref: string;
	    set: string;
	    type: string;
	    kind: string;
	    name: string;
	    names: Record<string, string>;
	    translators: Record<string, Array<string>>;
	    artists: string[];
	    effects: string[];
	    footnotes: carddb.Footnote[];
	    texts: Record<string, Text>;
	    stats: carddb.Stat[];
	    rewards: carddb.Reward[];
	    image: string;
	    images: Record<string, string>;
	    back?: string;
	    front?: string;
	
	    static createFrom(source: any = {}) {
	        return new CardInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.ref = source["ref"];
	        this.set = source["set"];
	        this.type = source["type"];
	        this.kind = source["kind"];
	        this.name = source["name"];
	        this.names = source["names"];
	        this.translators = source["translators"];
	        this.artists = source["artists"];
	        this.effects = source["effects"];
	        this.footnotes = this.convertValues(source["footnotes"], carddb.Footnote);
	        this.texts = this.convertValues(source["texts"], Text, true);
	        this.stats = this.convertValues(source["stats"], carddb.Stat);
	        this.rewards = this.convertValues(source["rewards"], carddb.Reward);
	        this.image = source["image"];
	        this.images = source["images"];
	        this.back = source["back"];
	        this.front = source["front"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace diag {
	
	export class Result {
	    variant: string;
	    frames: number;
	    seconds: number;
	    slow: number;
	    worstMs: number;
	    renderer: string;
	    vendor: string;
	    pixelRatio: number;
	    width: number;
	    height: number;
	    sky: boolean;
	    reducedMotion: boolean;
	    sounds: string[];
	    boardTrap: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Result(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.variant = source["variant"];
	        this.frames = source["frames"];
	        this.seconds = source["seconds"];
	        this.slow = source["slow"];
	        this.worstMs = source["worstMs"];
	        this.renderer = source["renderer"];
	        this.vendor = source["vendor"];
	        this.pixelRatio = source["pixelRatio"];
	        this.width = source["width"];
	        this.height = source["height"];
	        this.sky = source["sky"];
	        this.reducedMotion = source["reducedMotion"];
	        this.sounds = source["sounds"];
	        this.boardTrap = source["boardTrap"];
	    }
	}

}

export namespace host {
	
	export class Info {
	    running: boolean;
	    port: number;
	    addresses: string[];
	
	    static createFrom(source: any = {}) {
	        return new Info(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.running = source["running"];
	        this.port = source["port"];
	        this.addresses = source["addresses"];
	    }
	}
	export class TutorialInfo {
	    running: boolean;
	    address: string;
	
	    static createFrom(source: any = {}) {
	        return new TutorialInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.running = source["running"];
	        this.address = source["address"];
	    }
	}

}

export namespace lan {
	
	export class Game {
	    id: string;
	    host: string;
	    seats: number;
	    taken: number;
	    locked?: boolean;
	    started?: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Game(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.host = source["host"];
	        this.seats = source["seats"];
	        this.taken = source["taken"];
	        this.locked = source["locked"];
	        this.started = source["started"];
	    }
	}
	export class Found {
	    address: string;
	    protocol: number;
	    app: string;
	    games: Game[];
	
	    static createFrom(source: any = {}) {
	        return new Found(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.address = source["address"];
	        this.protocol = source["protocol"];
	        this.app = source["app"];
	        this.games = this.convertValues(source["games"], Game);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace legal {
	
	export class Part {
	    text: string;
	    url?: string;
	
	    static createFrom(source: any = {}) {
	        return new Part(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.text = source["text"];
	        this.url = source["url"];
	    }
	}
	export class Line {
	    parts: Part[];
	
	    static createFrom(source: any = {}) {
	        return new Line(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.parts = this.convertValues(source["parts"], Part);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace protocol {
	
	export class SeatInfo {
	    live: boolean;
	    game?: string;
	    host?: string;
	    started?: boolean;
	
	    static createFrom(source: any = {}) {
	        return new SeatInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.live = source["live"];
	        this.game = source["game"];
	        this.host = source["host"];
	        this.started = source["started"];
	    }
	}
	export class ServerStatus {
	    open: number;
	
	    static createFrom(source: any = {}) {
	        return new ServerStatus(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.open = source["open"];
	    }
	}

}

export namespace records {
	
	export class Card {
	    ref: string;
	    name: string;
	    type: string;
	    kind: string;
	    effects: string[];
	
	    static createFrom(source: any = {}) {
	        return new Card(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.ref = source["ref"];
	        this.name = source["name"];
	        this.type = source["type"];
	        this.kind = source["kind"];
	        this.effects = source["effects"];
	    }
	}
	export class End {
	    ended: number;
	    finished: boolean;
	    winners: number[];
	
	    static createFrom(source: any = {}) {
	        return new End(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.ended = source["ended"];
	        this.finished = source["finished"];
	        this.winners = source["winners"];
	    }
	}
	export class Seat {
	    seat: number;
	    name: string;
	    bot?: string;
	    bot_n?: number;
	
	    static createFrom(source: any = {}) {
	        return new Seat(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.seat = source["seat"];
	        this.name = source["name"];
	        this.bot = source["bot"];
	        this.bot_n = source["bot_n"];
	    }
	}
	export class Entry {
	    path: string;
	    name: string;
	    started: number;
	    players: Seat[];
	    finished: boolean;
	    winners: number[];
	    steps: number;
	    challenge: string;
	    teams?: number[];
	    why: string;
	
	    static createFrom(source: any = {}) {
	        return new Entry(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.path = source["path"];
	        this.name = source["name"];
	        this.started = source["started"];
	        this.players = this.convertValues(source["players"], Seat);
	        this.finished = source["finished"];
	        this.winners = source["winners"];
	        this.steps = source["steps"];
	        this.challenge = source["challenge"];
	        this.teams = source["teams"];
	        this.why = source["why"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	export class Step {
	    index: number;
	    n: number;
	    events: unknown;
	    view: unknown;
	
	    static createFrom(source: any = {}) {
	        return new Step(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.index = source["index"];
	        this.n = source["n"];
	        this.events = source["events"];
	        this.view = source["view"];
	    }
	}
	export class Turn {
	    number: number;
	    active: number;
	    step: number;
	
	    static createFrom(source: any = {}) {
	        return new Turn(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.number = source["number"];
	        this.active = source["active"];
	        this.step = source["step"];
	    }
	}
	export class Summary {
	    path: string;
	    game: string;
	    server: string;
	    started: number;
	    seats: Seat[];
	    sets: string[];
	    challenge: string;
	    teams?: number[];
	    difficulty: string;
	    cards: Card[];
	    steps: number;
	    turns: Turn[];
	    end?: End;
	    handle: number;
	
	    static createFrom(source: any = {}) {
	        return new Summary(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.path = source["path"];
	        this.game = source["game"];
	        this.server = source["server"];
	        this.started = source["started"];
	        this.seats = this.convertValues(source["seats"], Seat);
	        this.sets = source["sets"];
	        this.challenge = source["challenge"];
	        this.teams = source["teams"];
	        this.difficulty = source["difficulty"];
	        this.cards = this.convertValues(source["cards"], Card);
	        this.steps = source["steps"];
	        this.turns = this.convertValues(source["turns"], Turn);
	        this.end = this.convertValues(source["end"], End);
	        this.handle = source["handle"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace settings {
	
	export class HostSetup {
	    seats: number;
	    sets: string[];
	    detailed: boolean;
	    response_timer: number;
	    no_bonus_souls: boolean;
	    no_deck_ratios: boolean;
	    room_deck: boolean;
	    random_seats: boolean;
	    rollback: string;
	    picking: string;
	    draft_size: number;
	    mode: string;
	    challenge: string;
	    difficulty: string;
	    no_give_cents: boolean;
	
	    static createFrom(source: any = {}) {
	        return new HostSetup(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.seats = source["seats"];
	        this.sets = source["sets"];
	        this.detailed = source["detailed"];
	        this.response_timer = source["response_timer"];
	        this.no_bonus_souls = source["no_bonus_souls"];
	        this.no_deck_ratios = source["no_deck_ratios"];
	        this.room_deck = source["room_deck"];
	        this.random_seats = source["random_seats"];
	        this.rollback = source["rollback"];
	        this.picking = source["picking"];
	        this.draft_size = source["draft_size"];
	        this.mode = source["mode"];
	        this.challenge = source["challenge"];
	        this.difficulty = source["difficulty"];
	        this.no_give_cents = source["no_give_cents"];
	    }
	}
	export class RecentServer {
	    address: string;
	    name: string;
	
	    static createFrom(source: any = {}) {
	        return new RecentServer(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.address = source["address"];
	        this.name = source["name"];
	    }
	}
	export class Rejoin {
	    address: string;
	    token: string;
	    game: string;
	    via: string;
	
	    static createFrom(source: any = {}) {
	        return new Rejoin(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.address = source["address"];
	        this.token = source["token"];
	        this.game = source["game"];
	        this.via = source["via"];
	    }
	}
	export class Settings {
	    nickname: string;
	    recent: RecentServer[];
	    animation: string;
	    fullscreen: boolean;
	    mat: string;
	    dice: string;
	    no_end_turn_ask: boolean;
	    rejoin: Rejoin;
	    host: HostSetup;
	    lan_address: string;
	    language: string;
	    volume: number;
	    scale: number;
	    tutorial_offered: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Settings(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.nickname = source["nickname"];
	        this.recent = this.convertValues(source["recent"], RecentServer);
	        this.animation = source["animation"];
	        this.fullscreen = source["fullscreen"];
	        this.mat = source["mat"];
	        this.dice = source["dice"];
	        this.no_end_turn_ask = source["no_end_turn_ask"];
	        this.rejoin = this.convertValues(source["rejoin"], Rejoin);
	        this.host = this.convertValues(source["host"], HostSetup);
	        this.lan_address = source["lan_address"];
	        this.language = source["language"];
	        this.volume = source["volume"];
	        this.scale = source["scale"];
	        this.tutorial_offered = source["tutorial_offered"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace setup {
	
	export class ChallengeInfo {
	    id: string;
	    difficulties: string[];
	
	    static createFrom(source: any = {}) {
	        return new ChallengeInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.difficulties = source["difficulties"];
	    }
	}

}

export namespace update {
	
	export class Status {
	    current: string;
	    latest: string;
	    notes: string;
	    url: string;
	    releases: string;
	    asset: string;
	    newer: boolean;
	    canInstall: boolean;
	    reason: string;
	
	    static createFrom(source: any = {}) {
	        return new Status(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.current = source["current"];
	        this.latest = source["latest"];
	        this.notes = source["notes"];
	        this.url = source["url"];
	        this.releases = source["releases"];
	        this.asset = source["asset"];
	        this.newer = source["newer"];
	        this.canInstall = source["canInstall"];
	        this.reason = source["reason"];
	    }
	}

}

export namespace version {
	
	export class Info {
	    app: string;
	    engine: string;
	
	    static createFrom(source: any = {}) {
	        return new Info(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.app = source["app"];
	        this.engine = source["engine"];
	    }
	}

}

