// sync-csv.js — keep fuadex.csv in sync with last.fm so `node build-data.js` grows the FULL
// per-artist/album/track dataset (not just the live total). Run before build-data.js.
//
//   node sync-csv.js          → cheap forward delta (append scrobbles newer than the CSV's latest);
//                               if afterwards the CSV is still materially short of last.fm's reported
//                               total (export gaps / back-dated imports), it auto-falls-back to --full.
//   node sync-csv.js --full   → re-pull the ENTIRE history and rewrite the CSV (authoritative; also
//                               repairs lost-timestamp "1970" rows since the API has real dates).
//
// Usage:  LASTFM_API_KEY=xxx node sync-csv.js   (locally also reads ../culture/.env)
// CSV format matches the export: `artist,album,track,DD Mon YYYY HH:MM`, times in UTC (build-data.js
// applies TZ_OFFSET_HOURS to shift to local). Boundary dedup by (artist, track, minute-string).

const fs = require("fs"), path = require("path"), https = require("https");

let KEY = process.env.LASTFM_API_KEY;
if (!KEY) { try { const m = fs.readFileSync(path.join(__dirname, "../culture/.env"), "utf8").match(/LASTFM_API_KEY\s*=\s*(.+)/); if (m) KEY = m[1].trim(); } catch (e) {} }
if (!KEY) { console.error("Set LASTFM_API_KEY env var."); process.exit(1); }

const USER = "fuadex", CSV = path.join(__dirname, "fuadex.csv");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MIDX = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
const UA = "rotation-sync/1.0 (+https://fuad.au)";
const DRIFT_TOL = 40;   // if the CSV is more than this short of last.fm's total after a delta → full re-pull

const get = (url) => new Promise((res, rej) => {
  https.get(url, { headers: { "User-Agent": UA, "Accept": "application/json" } }, (r) => {
    let b = ""; r.on("data", c => b += c); r.on("end", () => {
      if (r.statusCode !== 200) return rej(new Error("HTTP " + r.statusCode + " · " + b.replace(/\s+/g, " ").slice(0, 120)));
      try { res(JSON.parse(b)); } catch (e) { rej(new Error("non-JSON · " + b.replace(/\s+/g, " ").slice(0, 120))); }
    });
  }).on("error", rej);
});
const getRetry = async (u, t = 4) => { let e; for (let i = 0; i < t; i++) { try { return await get(u); } catch (x) { e = x; console.error(`  retry ${i + 1}: ${x.message}`); await new Promise(r => setTimeout(r, 1500 * (i + 1))); } } throw e; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function parseLine(line) { const o = []; let c = "", q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === '"') { if (line[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; } else if (ch === '"') q = true; else if (ch === ",") { o.push(c); c = ""; } else c += ch; } o.push(c); return o; }
const fmtUTC = (uts) => { const d = new Date(uts * 1000), p = (n) => String(n).padStart(2, "0"); return `${p(d.getUTCDate())} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`; };
const csvEsc = (s) => { s = s == null ? "" : String(s); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
// Data overrides applied as rows are written to fuadex.csv (durable — re-applied on every pull).
// last.fm stored a batch of scrobbles under the literal artist "<Unknown>"; we identified them and
// rewrite artist/album/track to the real values here rather than soft-remapping downstream.
const cleanTrack = (t) => { const s = (t || "").replace(/_-_www\.[^\s]+/ig, "").replace(/_+/g, " ").replace(/^\d{1,3}\s*[-.\s]+/, "").trim(); return s || t; };
function fixUnknown(artist, album, track) {
  if (artist !== "<Unknown>") return [artist, album, track];
  const a = album || "";
  if (/sounds of violence/i.test(a) || a === "Onslaught") return ["Onslaught", "Sounds of Violence", cleanTrack(track)];
  if (a === "Sepultura") return ["Sepultura", "", cleanTrack(track)];
  if (/^cd\s*\d/i.test(a)) return ["deadmau5", "", cleanTrack(track)];
  if (a === "Him" || /greatest lovesongs|greatest love songs|screamworks|venus doom|this is only the beginning/i.test(a))
    return ["HIM", a === "Him" ? "" : a.replace(/^\s*\d{4}\s*-\s*/, ""), cleanTrack(track)];
  return [artist, album, track];
}
// scatter a bogus placeholder album onto the real releases its tracks belong to (per-track)
const ALBUM_REMAP = {
  // library fix 2027-01-03 (facts pass): album tracks scrobbled without an album
  ["Kamelot\x00"]: { "Falling like the Fahrenheit": "Silverthorn" },
  ["Rage Against the Machine\x00"]: { "Down Rodeo": "Evil Empire", "Snakecharmer": "Evil Empire", "Settle for Nothing": "Rage Against the Machine", "Bullet in the Head": "Rage Against the Machine", "Fistful of Steel": "Rage Against the Machine" },
  // library fix 2027-01-03 (facts pass): an album track scrobbled without an album
  ["Red Hot Chili Peppers\x00"]: { "Under the Bridge": "Blood Sugar Sex Magik" },
  // library fix 2026-12-31 (facts pass): tracks scrobbled without an album
  // library fix 2026-12-31 (facts pass): the B-side Moist Vagina, scrobbled from a bootleg
  // library fix 2027-01-01 (facts pass): two album tracks scrobbled without an album
  // library fix 2027-01-02 (facts pass): scrobbled without an album
  ["Overkill\x00"]: { "Goddamn Trouble": "The Grinding Wheel" },
  ["The Rolling Stones\x00"]: { "Doom and Gloom": "GRRR!" },
  ["Korpiklaani\x00"]: { "Lempo": "Noita", "Rauta": "Manala" },
  ["Nirvana\x00"]: { "Marijuana": "All Apologies / Rape Me" },
  ["Nirvana\x00Outcesticide VIII"]: { "Marijuana": "All Apologies / Rape Me" },
  ["Opeth\x00"]: { "Paragraph One": "The Last Will and Testament", "Would? (Alice In Chains cover)": "Burden" },
  // library fix 2026-12-29 (facts pass): tracks scrobbled without an album
  ["Meshuggah\x00"]: { "Clockworks": "The Violent Sleep of Reason", "Personae Non Gratae / Sum": "Catch Thirtythree" },
  // library fix 2026-12-28 (facts pass): single tracks scrobbled without an album
  ["Emigrate\x00"]: { "Face Down": "Temptation", "My World (Resident Evil Extinction)": "New York City" },
  // library fix 2026-12-28 (facts pass): remix album track scrobbled without an album
  ["Puscifer\x00"]: { "Apocalyptical (Re-Imagined by Trent Reznor and Atticus Ross)": "Existential Reckoning: Re-Wired" },
  // library fix 2026-12-28 (facts pass): a 2010 album track scrobbled without an album
  ["Hadouken!\x00"]: { "House Is Falling": "For the Masses" },
  // library fix 2026-12-28 (facts pass): songs scrobbled without an album; a best-of nobody lists, its one song is the English disc of Carolus Rex
  ["Sabaton\x00"]: { "Metal Crue": "Attero Dominatus", "Resist and Bite": "Heroes", "Carolus Rex (English Version)": "Carolus Rex" },
  ["Sabaton\x00War and Victory: The Best of Sabaton"]: { "Carolus Rex (English Version)": "Carolus Rex" },
  ["Jane's Addiction\x00"]: { "Superhero w/Lyrics": "Strays", "Had a Dad": "Nothing's Shocking" },
  // library fix 2026-12-28 (Stone Sour facts pass): "The Best of Stone Sour" is no official release; four rows scrobbled without an album
  ["Stone Sour\x00The Best of Stone Sour"]: { "Get Inside": "Stone Sour", "Orchids": "Stone Sour", "Choose": "Stone Sour", "Inhale": "Stone Sour", "Bother": "Stone Sour", "Take a Number": "Stone Sour", "Tumult": "Stone Sour", "Kill Everybody": "Stone Sour", "Road Hogs": "Stone Sour", "30/30-150": "Come What(ever) May", "Come What(ever) May": "Come What(ever) May", "Sillyworld": "Come What(ever) May", "Your God": "Come What(ever) May", "Through Glass": "Come What(ever) May", "Digital (Did You Tell)": "Audio Secrecy", "Say You'll Haunt Me": "Audio Secrecy", "Nylon 6/6": "Audio Secrecy", "Pieces": "Audio Secrecy", "The Bitter End": "Audio Secrecy", "Threadbare": "Audio Secrecy", "Home Again": "Audio Secrecy" },
  ["Stone Sour\x00"]: { "Love Gun": "Meanwhile in Burbank...", "Creeping Death": "Meanwhile in Burbank...", "Children of the Grave": "Meanwhile in Burbank...", "Gone Sovereign/Absolute Zero": "Gone Sovereign / Absolute Zero" },
  // library fix 2026-12-26 (Faith No More facts pass): two songs scrobbled on the best-of whose own releases had no album row
  ["Faith No More\x00This Is It: The Best of Faith No More"]: { "Arabian Disco": "We Care a Lot", "The Perfect Crime": "Bill & Ted's Bogus Journey" },
  // library fix 2026-12-25 (Unlike Pluto facts pass): advance singles of Kiss Collapse (2025), Double Daze (2026) and Loud Fantasy, Quiet Reality (2021), which had no album row; one single scrobbled without an album
  ["Unlike Pluto\x00Boom"]: { "Boom": "Kiss Collapse" },
  ["Unlike Pluto\x00Letting Go"]: { "Letting Go": "Kiss Collapse" },
  ["Unlike Pluto\x00Hide My Tears"]: { "Hide My Tears": "Kiss Collapse" },
  ["Unlike Pluto\x00Betray"]: { "Betray": "Kiss Collapse" },
  ["Unlike Pluto\x0050 50"]: { "50 50": "Kiss Collapse" },
  ["Unlike Pluto\x00Overstimulated"]: { "Overstimulated": "Kiss Collapse" },
  ["Unlike Pluto\x00Wrong"]: { "Wrong": "Kiss Collapse" },
  ["Unlike Pluto\x00Crown"]: { "Crown": "Kiss Collapse" },
  ["Unlike Pluto\x00Whisper to Me"]: { "Whisper to Me": "Kiss Collapse" },
  ["Unlike Pluto\x00If I Disappear"]: { "If I Disappear": "Kiss Collapse" },
  ["Unlike Pluto\x00Insanium"]: { "Insanium": "Kiss Collapse" },
  ["Unlike Pluto\x00Paranoia"]: { "PARANOIA": "Kiss Collapse", "Paranoia": "Kiss Collapse" },
  ["Unlike Pluto\x00Thread"]: { "Thread": "Double Daze" },
  ["Unlike Pluto\x00Night"]: { "Night": "Double Daze" },
  ["Unlike Pluto\x00A Cautionary Tale"]: { "A Cautionary Tale": "Loud Fantasy, Quiet Reality" },
  ["Unlike Pluto\x00"]: { "Found You (ft. Michelle Buzz)": "Found You (feat. Michelle Buzz)" },
  // library fix 2026-12-25 (Nothing's Carved In Stone facts pass): four advance singles of the 2019 album By Your Side, which had no album row
  ["Nothing’s Carved In Stone\x00Who Is"]: { "Who Is": "By Your Side" },
  ["Nothing’s Carved In Stone\x00One Thing"]: { "One Thing": "By Your Side" },
  ["Nothing’s Carved In Stone\x00Blow It Up"]: { "Blow It Up": "By Your Side" },
  ["Nothing’s Carved In Stone\x00Beginning"]: { "Beginning": "By Your Side" },
  ["Nothing's Carved In Stone\x00Who Is"]: { "Who Is": "By Your Side" },
  ["Nothing's Carved In Stone\x00One Thing"]: { "One Thing": "By Your Side" },
  ["Nothing's Carved In Stone\x00Blow It Up"]: { "Blow It Up": "By Your Side" },
  ["Nothing's Carved In Stone\x00Beginning"]: { "Beginning": "By Your Side" },
  // library fix 2026-12-25 (Helloween, Ozzy Osbourne): one Helloween song scrobbled without an album (Straight Out of Hell, 2013, track 1); three songs scrobbled under a game soundtrack title go back to their albums; the 2019 single Under the Graveyard is track 5 of Ordinary Man (2020)
  ["Helloween\x00"]: { "Nabataea": "Straight Out of Hell" },
  ["Ozzy Osbourne\x00Brütal Legend"]: { "Believer": "Diary of a Madman", "Diary of a Madman": "Diary of a Madman", "Mr. Crowley": "Blizzard of Ozz" },
  ["Ozzy Osbourne\x00"]: { "Under the Graveyard": "Ordinary Man" },
  // Tokio Hotel (library fix 2026-12-25): two songs scrobbled with no album; Hey You homed on Humanoid (2009, English track 10), 1000 Meere on the 2007 single that first carried it
  ["Tokio Hotel\x00"]: { "Hey You": "Humanoid", "1000 Meere": "An deiner Seite (Ich bin da)" },
  // I:Scintilla (2026-12-24): one play scrobbled with an empty album; the song opens the 2010 album
  ["I:Scintilla\x00"]: { "Swimmers Can Drown": "Dying & Falling" },
  // AC/DC (library fix 2026-12-24): Play Ball scrobbled with no album; homed on Rock or Bust (2014, track 2)
  ["AC/DC\x00"]: { "Play Ball": "Rock or Bust" },
  // Andromida (library fix 2026-12-24): seven tracks of the 2020 album Timeless sat on their advance-single rows; homed on the album, which creates the album row
  ["Andromida\x00Abstraction"]: { "Abstraction": "Timeless" },
  ["Andromida\x00Dimensions"]: { "Dimensions": "Timeless" },
  ["Andromida\x00Dissimulation"]: { "Dissimulation": "Timeless" },
  ["Andromida\x00Universal"]: { "Universal": "Timeless" },
  ["Andromida\x00Panspermia"]: { "Panspermia": "Timeless" },
  ["Andromida\x00Limitless"]: { "Limitless": "Timeless" },
  ["Andromida\x00Fortitude"]: { "Fortitude": "Timeless" },
  // library fix 2026-12-24: two beats:metaphysical singles scrobbled without an album (28 and 25 Nov 2013 on the act's own page)
  ["beats:metaphysical\x00"]: { "Gerockt! Gepunkt!": "Gerockt! Gepunkt!", "Small room, sad people looking in various directions": "Small room, sad people looking in various directions" },
  // Hiroyuki Sawano (library fix 2026-12-23): one scrobble of aLIEz arrived under a video-upload title with no album; the song was first issued on the single A/Z | aLIEz (10 Sept 2014)
  ["Hiroyuki Sawano\x00"]: { "aLIEz Aldnoah Zero Full": "A/Z | aLIEz" },
  // library fix 2026-12-22 (tranche 6f): the two Gurren Lagann cues were scrobbled under soundtrack-titled artists with an empty album; they belong to the 2008 soundtrack (disc 1, tracks 10 and 23)
  ["Gurren Lagann\x00"]: { "Nikopol": "Tengen Toppa Gurren Lagann Original Soundtrack", "23 - To Hell with Your Combi / Gattai nante Kusokurae!! / 合体なんてクソくらえ!!": "Tengen Toppa Gurren Lagann Original Soundtrack" },
  ["Gurren Lagann OST Disc 1\x00"]: { "10 - Nikopol": "Tengen Toppa Gurren Lagann Original Soundtrack", "23 - To Hell with Your Combi / Gattai nante Kusokurae!! / 合体なんてクソくらえ!!": "Tengen Toppa Gurren Lagann Original Soundtrack" },
  // library fix 2026-12-29 (LANDMVRKS facts pass): three advance singles of the 2025 album, which had no row of its own
  ["LANDMVRKS\x00Creature"]: { "Creature": "The Darkest Place I've Ever Been" },
  ["LANDMVRKS\x00Sulfur"]: { "Sulfur": "The Darkest Place I've Ever Been" },
  ["LANDMVRKS\x00A Line in the Dust"]: { "A Line in the Dust": "The Darkest Place I've Ever Been" },
  // library fix 2026-12-22 (Hilltop Hoods facts pass): three songs of the 2025 album Fall from the Light were on single rows or no release; one album-less duplicate of a Walking Under Stars song
  ["Hilltop Hoods\x00Don’t Happy, Be Worry"]: { "Don’t Happy, Be Worry": "Fall from the Light" },
  ["Hilltop Hoods\x00Laced Up"]: { "Laced Up": "Fall from the Light" },
  ["Hilltop Hoods\x00"]: { "Don’t Happy, Be Worry": "Fall from the Light", "The Gift (feat. Marlon)": "Fall from the Light", "The Gift  ft. Marlon": "Fall from the Light", "Live & Let Go Feat. Maverick Sabre & Brother Ali": "Walking Under Stars", "Live And Let Go": "Walking Under Stars" },
  // library fix 2026-12-22 (t5 g3): PowerNerd promo-video play -> the PowerNerd album row; MGK playlist row, Dimmu Borgir game-soundtrack row and the Jessica Winter single -> their releases
  ["Devin Townsend\x00"]: { "PowerNerd": "PowerNerd" },
  ["Machine Gun Kelly\x00Pop Punk Songs"]: { "bloody valentine": "Tickets to My Downfall" },
  ["Dimmu Borgir\x00Brütal Legend"]: { "Progenies of the Great Apocalypse": "Death Cult Armageddon" },
  ["Jessica Winter\x00Funeral"]: { "Funeral": "More Sad Music" },
  // Library fixes 2026-12-22 (t5 g1): A Day to Remember - the Miracle and Feedback single rows homed on Big Ole Album Vol. 1 (2025; tracks 9 and 2), which creates the album row; Nightwish - the album-less The Greatest Show on Earth row homed on Endless Forms Most Beautiful (track 11), and the Noise single row homed on HUMAN. :II: NATURE. (2020; track 2), which creates the album row
  ["A Day to Remember\x00Miracle"]: { "Miracle": "Big Ole Album Vol. 1" },
  ["A Day to Remember\x00Feedback"]: { "Feedback": "Big Ole Album Vol. 1" },
  ["Nightwish\x00"]: { "The Greatest Show on Earth": "Endless Forms Most Beautiful" },
  ["Nightwish\x00Noise"]: { "Noise": "HUMAN. :II: NATURE." },
  // Kendrick Lamar (library fix 2026-12-22): the album-less m.A.A.d city row homed on good kid, m.A.A.d city (track 8); creates the album row
  ["Kendrick Lamar\x00"]: { "m.A.A.d. City (feat. MC Eiht)": "good kid, m.A.A.d city" },
  // Library fixes 2026-12-22: Smashing Pumpkins — Doomsday Clock (EMPTY album) homed on Zeitgeist, the soundtrack song off its radio-single string onto the Batman & Robin soundtrack; Pearl Jam — three album-less rows homed, one upload title and one run-together title restored first
  ["The Smashing Pumpkins\x00"]: { "Doomsday Clock": "Zeitgeist" },
  ["Smashing Pumpkins\x00The Beginning Is The End Is The Beginning (Radio Single)"]: { "The Beginning is the End is the Beginning": "Batman & Robin: Music from and Inspired by the Motion Picture" },
  ["Pearl Jam\x00"]: { "Do the Evolution": "Yield", "Better Man": "Vitalogy", "Daughter": "Vs." },
  // Library fixes 2026-12-22: Lia Lia's single re-homed on its album Armor (track 6; the album has no other row); The Glitch Mob remix row named after the 2015 remix album (the parenthesised string was being merged into the 2014 LP) and Beyond Monday homed on Drink the Sea (deluxe-edition bonus track); Blanck Mass Chernobyl homed on the 2011 debut
  ["Lia Lia\x00Boogiepop Blitzkrieg Blob"]: { "Boogiepop Blitzkrieg Blob": "Armor" },
  ["The Glitch Mob\x00Love Death Immortality (Remixes)"]: { "Carry the Sun (Mord Fustang Remix)": "Love Death Immortality Remixes" },
  ["The Glitch Mob\x00"]: { "Beyond Monday": "Drink the Sea" },
  ["Blanck Mass\x00"]: { "Chernobyl": "Blanck Mass" },
  // Yoko Kanno (library fix 2026-12-22): the Terror in Resonance rows arrived under the artist string 'Zankyou no Terror OST' with an EMPTY album; named after their two soundtrack albums (facts pass: 18 rows on the first, 13 on the second)
  ["Zankyou no Terror OST\x00"]: { "lolol": "Terror in Resonance (Original Soundtrack)", "von (feat. Arnor Dan)": "Terror in Resonance (Original Soundtrack)", "ess": "Terror in Resonance (Original Soundtrack)", "saga": "Terror in Resonance (Original Soundtrack)", "fugl": "Terror in Resonance (Original Soundtrack)", "hanna (feat. Hanna Berglind)": "Terror in Resonance (Original Soundtrack)", "Veat": "Terror in Resonance (Original Soundtrack)", "lava (feat. POP ETC)": "Terror in Resonance (Original Soundtrack)", "Walt": "Terror in Resonance (Original Soundtrack)", "birden (feat. Arnor Dan)": "Terror in Resonance (Original Soundtrack)", "Fa": "Terror in Resonance (Original Soundtrack)", "nc17": "Terror in Resonance (Original Soundtrack)", "is (feat. POP ETC)": "Terror in Resonance (Original Soundtrack)", "22 (feat. Ryo Nagano)": "Terror in Resonance (Original Soundtrack)", "seele": "Terror in Resonance (Original Soundtrack)", "lev low": "Terror in Resonance (Original Soundtrack)", "ili lolol": "Terror in Resonance (Original Soundtrack)", "bless (feat. Arnor Dan)": "Terror in Resonance (Original Soundtrack)", "kvak": "Terror in Resonance (Original Soundtrack 2: Crystalized)", "crystalized": "Terror in Resonance (Original Soundtrack 2: Crystalized)", "ioloi": "Terror in Resonance (Original Soundtrack 2: Crystalized)", "velle": "Terror in Resonance (Original Soundtrack 2: Crystalized)", "orfn": "Terror in Resonance (Original Soundtrack 2: Crystalized)", "juno": "Terror in Resonance (Original Soundtrack 2: Crystalized)", "wolke": "Terror in Resonance (Original Soundtrack 2: Crystalized)", "alois": "Terror in Resonance (Original Soundtrack 2: Crystalized)", "future terror": "Terror in Resonance (Original Soundtrack 2: Crystalized)", "vad": "Terror in Resonance (Original Soundtrack 2: Crystalized)", "pcp": "Terror in Resonance (Original Soundtrack 2: Crystalized)", "vial": "Terror in Resonance (Original Soundtrack 2: Crystalized)", "elan": "Terror in Resonance (Original Soundtrack 2: Crystalized)" },
  // Aphex Twin (library fix 2026-12-22): a bogus album string (Healing Emplinx matches no release; Stone In Focus is Selected Ambient Works Volume II track 19), the track i filed under a Volume II string (it is on 85-92), and three rows scrobbled with an EMPTY album string
  ["Aphex Twin\x00Healing Emplinx"]: { "Stone In Focus": "Selected Ambient Works, Volume II" },
  ["Aphex Twin\x00Selected Ambient Works II"]: { "i": "Selected Ambient Works 85-92" },
  ["Aphex Twin\x00"]: { "minipops 67 [120.2][source field mix]": "Syro", "Flim": "Come to Daddy", "CIRKLON3": "Cheetah" },
  // Mogwai (library fix 2026-12-22): three rows scrobbled with an EMPTY album string homed on their albums (The Hawk Is Howling opener; Come On Die Young track 7; Young Team track 8), two upload/misspelt titles restored first
  ["Mogwai\x00"]: { "I'm Jim Morrison I'm Dead": "The Hawk is Howling", "May Nothing but Happiness Come Through Your Door": "Come On Die Young", "R U Still in 2 It": "Young Team" },
  // Knife Party (library fix 2026-12-22): rows scrobbled with an EMPTY album string, homed to their EPs (facts pass: Haunted House 2013 = Power Glove / LRAD / EDM Death Machine; Rage Valley 2012 = Bonfire / Sleaze); the whole-album upload row homed on the album
  ["Knife Party\x00"]: { "Power Glove": "Haunted House", "LRAD": "Haunted House", "EDM Death Machine": "Haunted House", "Bonfire": "Rage Valley", "Sleaze": "Rage Valley", "Abandon Ship (FULL ALBUM)": "Abandon Ship" },
  // Onslaught (2026-09-11): the "Let There Be Rock" album row = the 1993 Japanese The Force bonus set; empty-album ISOS rows
  ["Onslaught\u0000Let There Be Rock"]: { "Let There Be Rock (AC/DC Cover)": "The Force", "Metal Forces (Live)": "The Force", "Power from hell/Angels of death (live)": "The Force" },
  ["Onslaught\u0000"]: { "Asylum": "In Search Of Sanity", "In Search Of Sanity": "In Search Of Sanity", "Shellshock": "In Search Of Sanity", "Lightning War": "In Search Of Sanity", "Let There Be Rock": "In Search Of Sanity", "Blood Upon The Ice": "In Search Of Sanity" },
  // Marilyn Manson (Fuad 2026-09-11): unhomed / single-named rows homed per the DV sleeve tables (titles remapped first)
  ["Marilyn Manson\u0000"]: { "Killing Strangers": "The Pale Emperor", "This Is the New Shit": "Golden Age Of Grotesque", "Four Rusted Horses": "The High End of Low" },
  ["Marilyn Manson\u0000In The Air Tonight"]: { "As Sick As The Secrets Within": "As Sick As The Secrets Within" },
  ["Marilyn Manson\u0000Exit Wound"]: { "Exit Wound": "One Assassination Under God - Chapter 2" },
  // Pendulum (Fuad 2026-09-06): the 2020 double A-side scrobbled as an album "Nothing For Free" → the Elemental EP that collects it
  ["Pendulum\x00Nothing For Free"]: { "Driver": "Elemental", "Nothing For Free": "Elemental" },
  // Mick Gordon (Fuad 2026-09-06): rows scrobbled with an EMPTY album string, homed to their official releases by (remapped) title
  ["Mick Gordon\x00"]: { "The Super Gore Nest": "DOOM Eternal (Original Game Soundtrack)", "BFG 10k": "DOOM Eternal (Original Game Soundtrack)", "Demonic Corruption": "DOOM Eternal (Original Game Soundtrack)", "The Only Thing They Fear Is You": "DOOM Eternal (Original Game Soundtrack)", "Rip & Tear": "DOOM (Original Game Soundtrack)", "BFG Division": "DOOM (Original Game Soundtrack)", "Flesh & Metal": "DOOM (Original Game Soundtrack)" },
  // Motörhead (Fuad 2026-09-12, folds approved): three rows scrobbled with an empty album string; DV-A sleeves home them (Rock Out = Motörizer 2008 tr.4; Crying Shame = Aftershock 2013 tr.10; Enter Sandman = the 2023 stand-alone single)
  ["Motörhead\x00"]: { "Rock Out": "Motörizer", "Crying Shame": "Aftershock", "Enter Sandman": "Enter Sandman" },
  // God Is an Astronaut (Fuad 2026-09-06): remaster-edition album strings fold into the albums
  ["God Is an Astronaut\x00God Is An Astronaut (2011 Remastered Edition)"]: { "Loss": "God Is An Astronaut", "Shadows": "God Is An Astronaut" },
  ["God Is an Astronaut\x00The End Of The Beginning (2011 Remastered Edition)"]: { "Fall From the Stars": "The End of the Beginning" },
  // Strapping Young Lad (Fuad 2026-09-06): one Zen scrobble tagged to The New Black; Zen is Alien track 10.
  ["Strapping Young Lad\x00The New Black"]: { "Zen": "Alien" },
  // Arch Enemy (Fuad 2026-09-11): the truncated "Manifesto of" album string is the same 2009 compilation (titles remapped first)
  ["Arch Enemy\x00Manifesto of"]: { "Burning Angel": "Manifesto of Arch Enemy (Best Of)", "I Will Live Again": "Manifesto of Arch Enemy (Best Of)", "Blood On Your Hands": "Manifesto of Arch Enemy (Best Of)", "Taking Back My Soul": "Manifesto of Arch Enemy (Best Of)", "Nemesis": "Manifesto of Arch Enemy (Best Of)", "We Will Rise": "Manifesto of Arch Enemy (Best Of)", "Revolution Begins": "Manifesto of Arch Enemy (Best Of)", "My Apocalypse": "Manifesto of Arch Enemy (Best Of)", "Ravenous": "Manifesto of Arch Enemy (Best Of)", "Dead Eyes See No Future": "Manifesto of Arch Enemy (Best Of)" },
  // Massive Attack (Fuad 2026-09-07): live "(with …)" rows scrobbled with an EMPTY album string fold onto the album cuts (titles remapped first)
  ["Massive Attack\x00"]: { "Safe From Harm": "Blue Lines", "Unfinished Sympathy": "Blue Lines", "Teardrop": "Mezzanine", "Angel": "Mezzanine" },
  ["Linkin Park\x00Mój Album"]: {
    "Numb": "Meteora", "From the Inside": "Meteora", "Somewhere I Belong": "Meteora",
    "Faint": "Meteora", "Breaking the Habbit": "Meteora",
    "In the End": "Hybrid Theory", "Points of Authority (remix)": "Hybrid Theory",
    "Points of Authority (Cristal Remix)": "Reanimation", "By My Self (Remix)": "Reanimation",
  },
};
// strip junk tags so fragmented variants merge: [FLAC]/[Deluxe]/[Left]…, "Disc 1"/"(Disc 1 of 2)"/"CD1", leading "YYYY - "
const cleanAlbum = (name) => {
  if (!name) return name;
  const s = name.replace(/\s*\[[^\]]*\]/g, "").replace(/\s*\(?\s*(?:disc|cd|disk)\s*\d+(?:\s*of\s*\d+)?\s*\)?/ig, "")
    .replace(/^\s*\d{4}\s*[-–—]\s*/, "").replace(/\s{2,}/g, " ").trim().replace(/[\s:–—-]+$/, "").trim();
  return s || name;
};
// all data-hygiene overrides in one place; applied on every pulled row AND to the existing CSV (--fixcsv)
// TRACK_REMAP (Fuad 2026-09-06): mis-tagged track titles → the release title. Keyed artist\x00track.
const TRACK_REMAP = {
  ["Rage Against the Machine\x00Snakecharmer (album Evil Empire)"]: "Snakecharmer",
  // library fix 2027-01-02: Coverkill opens with the band playing Motörhead's "Overkill" live; not their own 1985 song of that name (keyed with the album)
  ["Overkill\x00Coverkill\x00Overkill"]: "Overkill (Live)",
  // library fix 2026-12-28 (facts pass): the version tag is not part of the title (same recording as on the EP)
  ["Dream State\x00White Lies - Original"]: "White Lies",
  // library fix 2026-12-28 (facts pass): official titles
  ["Kat\x00W Bezksztaltnej Bryle..."]: "W bezkształtnej bryle uwięziony",
  ["Kat\x00Bez Pamieci"]: "Bez pamięci",
  ["Kat\x00Dziewczyna W Cierniowej Koroni"]: "Dziewczyna w cierniowej koronie",
  ["Kat\x00Diabelski Dom Część II"]: "Diabelski dom cz. II",
  ["Kat\x00Mag - Sex"]: "Mag-sex",
  ["Kat\x00Devil's House - Part Iii"]: "Devil's House - Part III",
  ["Emigrate\x00I'M STILL ALIVE"]: "I'm Still Alive",
  ["Emigrate\x00YOU CAN'T RUN AWAY"]: "You Can't Run Away",
  ["Orgy\x00Suck it"]: "Suck It",
  // library fix 2026-12-28: the title on the release
  ["Thank You Scientist\x00Leave Your Light On"]: "Leave The Light On",
  // library fix 2026-12-28 (facts pass): shop tags off the official titles
  ["Monuments\x00Ivory [Explicit]"]: "Ivory",
  ["Monuments\x00Denial (feat. Spencer Sotelo)"]: "Denial",
  // library fix 2026-12-28 (facts pass): official spellings
  ["Sabaton\x00Metal Crue"]: "Metal Crüe",
  ["Sabaton\x00The The Final Solution"]: "The Final Solution",
  ["Sabaton\x00Carolus Rex (English Version)"]: "Carolus Rex",
  ["Jane's Addiction\x00Superhero w/Lyrics"]: "Superhero",
  ["Jane's Addiction\x00Irresistable Force (Met the Immovable Object)"]: "Irresistible Force (Met the Immovable Object)",
  ["Jane's Addiction\x00Irresistible Force"]: "Irresistible Force (Met the Immovable Object)",
  ["Jane's Addiction\x00Stop"]: "Stop!",
  ["Black River\x00Amercian Way"]: "American Way",
  ["Black River\x00Locomotiv"]: "Lokomotiv",
  ["Black River\x00Free Man (accoustic)"]: "Free Man (acoustic)",
  ["Black River\x00Free Man - Acoustic"]: "Free Man (acoustic)",
  ["Black River\x00FLYING HIGH"]: "Flying High",
  ["Black River\x00THE REBEL"]: "The Rebel",
  ["Black River\x00WORLD IN BLACK"]: "World in Black",
  ["Black River\x00MONSTER"]: "Monster",
  ["Black River\x00R'n'R HELL"]: "R'n'R Hell",
  ["Stone Sour\x00Take A Number"]: "Take a Number", // library fix 2026-12-28
  // library fix 2026-12-22 (Hilltop Hoods facts pass): three songs of the 2025 album Fall from the Light were on single rows or no release; one album-less duplicate of a Walking Under Stars song
  ["Hilltop Hoods\x00The Gift  ft. Marlon"]: "The Gift (feat. Marlon)",
  ["Hilltop Hoods\x00Live & Let Go Feat. Maverick Sabre & Brother Ali"]: "Live And Let Go",
  // library fix 2026-12-22 (t5 g3): PowerNerd promo-video play -> the PowerNerd album row; MGK playlist row, Dimmu Borgir game-soundtrack row and the Jessica Winter single -> their releases
  ["Devin Townsend\x00PowerNerd (Official Promo Video)"]: "PowerNerd",
  // Library fixes 2026-12-22: Smashing Pumpkins — Doomsday Clock (EMPTY album) homed on Zeitgeist, the soundtrack song off its radio-single string onto the Batman & Robin soundtrack; Pearl Jam — three album-less rows homed, one upload title and one run-together title restored first
  ["Pearl Jam\x00Do the Evolution (Official HD Video)"]: "Do the Evolution",
  ["Pearl Jam\x00Betterman"]: "Better Man",
  // Aphex Twin (library fix 2026-12-22): a bogus album string (Healing Emplinx matches no release; Stone In Focus is Selected Ambient Works Volume II track 19), the track i filed under a Volume II string (it is on 85-92), and three rows scrobbled with an EMPTY album string
  ["Aphex Twin\x00minipops 67 [120.2]"]: "minipops 67 [120.2][source field mix]",
  // Mogwai (library fix 2026-12-22): three rows scrobbled with an EMPTY album string homed on their albums (The Hawk Is Howling opener; Come On Die Young track 7; Young Team track 8), two upload/misspelt titles restored first
  ["Mogwai\x00May nothing but hapiness come through your door"]: "May Nothing but Happiness Come Through Your Door",
  ["Mogwai\x00R U Still in 2 It (High Quality)"]: "R U Still in 2 It",
  // alt-J (2026-09-21): the second half of the ALT split above — the mangled title still
  // carries the rest of the artist name. Applied AFTER the artist remap, so the key wears alt-J.
  ["alt-J\x00J (∆) Breezeblocks"]: "Breezeblocks",
  ["Onslaught\u0000Into the Abyss (Intro)"]: "(Into the Abyss)",
  ["Onslaught\u000001 - Into The Abyss (Intro)"]: "(Into the Abyss)",
  ["Onslaught\u0000End of the Storm (Outro)"]: "(End of the Storm)",
  ["Onslaught\u000010 - End Of The Storm (Outro)"]: "(End of the Storm)",
  // Onslaught (2026-09-11b): library titles → the MB album-spine spelling, so played rows sit on their spine entries (the SYL Polyphony class)
  ["Onslaught\u0000A Prayer For The Dead"]: "Prayer for the Dead",
  ["Onslaught\u0000Into The Abyss (Intro)"]: "(Into the Abyss)",
  ["Onslaught\u0000End Of The Storm (Outro)"]: "(End of the Storm)",
  ["Onslaught\u0000Bomber (feat. Phil Campbell & Tom Angelripper)"]: "Bomber",
  ["Onslaught\u0000Onslaught (Power From Hell)"]: "Damnation / Onslaught (Power from Hell)",
  ["Onslaught\u0000The Devils Legion"]: "The Devil's Legion",
  // Onslaught (2026-09-11, DV sleeve tracklists): truncated ISOS/Force rows, Power From Hell duplicates, Bomber title forms
  ["Onslaught\u0000In Search of Sanity - 01 - As"]: "Asylum",
  ["Onslaught\u0000In Search of Sanity - 02 - In"]: "In Search Of Sanity",
  ["Onslaught\u0000In Search of Sanity - 03 - Sh"]: "Shellshock",
  ["Onslaught\u0000In Search of Sanity - 04 - Li"]: "Lightning War",
  ["Onslaught\u0000In Search of Sanity - 05 - Le"]: "Let There Be Rock",
  ["Onslaught\u0000In Search of Sanity - 06 - Bl"]: "Blood Upon The Ice",
  ["Onslaught\u0000In Search of Sanity - 07 - We"]: "Welcome To Dying",
  ["Onslaught\u0000In Search of Sanity - 08 - Po"]: "Powerplay",
  ["Onslaught\u0000In Search of Sanity - 09 - Co"]: "Confused",
  ["Onslaught\u0000The Force - 06 - Contract in"]: "Contract In Blood",
  ["Onslaught\u0000The Force - 07 - Thrash 'till"]: "Thrash Till The Death",
  ["Onslaught\u0000Skull Crusher 1"]: "Skullcrusher I",
  ["Onslaught\u0000Skull Crusher 2"]: "Skullcrusher II",
  ["Onslaught\u0000The Devils Legion part 1"]: "The Devils Legion",
  ["Onslaught\u0000The Devils Legion part 2"]: "The Devils Legion",
  ["Onslaught\u0000Damnation Onslaught"]: "Onslaught (Power From Hell)",
  // Marilyn Manson (Fuad 2026-09-11): acoustic / soundtrack / edit / duplicate rows fold onto the song
  ["Marilyn Manson\u0000Day 3"]: "Third Day of a Seven Day Binge",
  ["Marilyn Manson\u0000Fated, Faithful, Fatal"]: "The Mephistopheles of Los Angeles",
  ["Marilyn Manson\u0000Fall of the House of Death"]: "Odds of Even",
  ["Marilyn Manson\u0000Killing Strangers (John Wick Soundtrack)"]: "Killing Strangers",
  ["Marilyn Manson\u0000This Is The New Shit (The Matrix Reloaded)"]: "This Is the New Shit",
  ["Marilyn Manson\u0000Doll-Dagga Buzz-Buzz Ziggety-Zag (Album Version Explicit)"]: "Doll-Dagga Buzz-Buzz Zigety-Za",
  ["Marilyn Manson\u0000Use Your Fist And Not Your Mouth (Album Version Explicit)"]: "Use Your Fist and Not Your Mouth",
  ["Marilyn Manson\u0000use your fist not your mouth"]: "Use Your Fist and Not Your Mouth",
  ["Marilyn Manson\u0000No Reflection (radio edit)"]: "No Reflection",
  ["Marilyn Manson\u0000As Sick As The Secrets Of - Sleep"]: "As Sick As The Secrets Within",
  ["Marilyn Manson\u0000Four Rusted hoses"]: "Four Rusted Horses",
  // Hyper (Fuad 2026-09-06): Beatport-style Original Mix suffixes stripped so album rows meet their plain-title twins
  ["Hyper\x00Bully - Original Mix"]: "Bully",
  ["Hyper\x00Clockwork (Original Mix)"]: "Clockwork",
  ["Hyper\x00Clockwork - Original Mix"]: "Clockwork",
  ["Hyper\x00Controllin Me - Original Mix"]: "Controllin Me",
  ["Hyper\x00Games (Original Mix)"]: "Games",
  ["Hyper\x00Ghost - Original Mix"]: "Ghost",
  ["Hyper\x00He Rises (Original Mix)"]: "He Rises",
  ["Hyper\x00He Rises - Original Mix"]: "He Rises",
  ["Hyper\x00Heartbeats - Original Mix"]: "Heartbeats",
  ["Hyper\x00It's a Trap (Original Mix)"]: "It's a Trap",
  ["Hyper\x00Lies (Original Mix)"]: "Lies",
  ["Hyper\x00Lies - Original Mix"]: "Lies",
  ["Hyper\x00Live Forever - Original Mix"]: "Live Forever",
  ["Hyper\x00Out of Time (Original Mix)"]: "Out of Time",
  ["Hyper\x00Out of Time - Original Mix"]: "Out of Time",
  ["Hyper\x00Resurrection - Original Mix"]: "Resurrection",
  ["Hyper\x00Say Goodnight (Original Mix)"]: "Say Goodnight",
  ["Hyper\x00Scream For Me - Original Mix"]: "Scream For Me",
  ["Hyper\x00Sirens - Original Mix"]: "Sirens",
  ["Hyper\x00Spoiler - Original Mix"]: "Spoiler",
  ["Hyper\x00Take Me Away (Original Mix)"]: "Take Me Away",
  ["Hyper\x00Take Me Away - Original Mix"]: "Take Me Away",
  ["Hyper\x00The Battle - Original Mix"]: "The Battle",
  ["Hyper\x00The Fallen - Original Mix"]: "The Fallen",
  // Pendulum (Fuad 2026-09-06): duplicate Island Pt. II row folded into the album's title form
  ["Pendulum\x00The Island, Pt. II (Dusk)"]: "The Island - Pt. 2 (Dusk)",
  ["Pendulum\x00The Island - Pt. II (Dusk)"]: "The Island - Pt. 2 (Dusk)",
  // Mick Gordon (Fuad 2026-09-06): strip fan suffixes / numbered prefixes to the official titles
  ["Mick Gordon\x00The Super Gore Nest (DOOM Eternal OST)"]: "The Super Gore Nest",
  ["Mick Gordon\x00BFG 10k (DOOM Eternal OST)"]: "BFG 10k",
  ["Mick Gordon\x00Demonic Corruption (DOOM Eternal OST)"]: "Demonic Corruption",
  ["Mick Gordon\x00The Only Thing They Fear is You (DOOM Eternal OST)"]: "The Only Thing They Fear Is You",
  ["Mick Gordon\x0002. Rip & Tear"]: "Rip & Tear",
  ["Mick Gordon\x0011. BFG Division"]: "BFG Division",
  ["Mick Gordon\x0008. Flesh & Metal"]: "Flesh & Metal",
  ["Strapping Young Lad\x00Plyophony"]: "Polyphony", // The New Black track 10
  // Massive Attack (Fuad 2026-09-07): duplicate rows fold onto the album cuts
  ["Massive Attack\x00Antistar - Includes Hidden Track 'LP4'"]: "Antistar",
  ["Massive Attack\x00Antistar (Includes Hidden Track 'LP4')"]: "Antistar",
  ["Massive Attack\x00Unfinished Sympathy (2012 Mix/Master)"]: "Unfinished Sympathy",
  ["Massive Attack\x00Safe From Harm (2012 Mix/Master)"]: "Safe From Harm",
  ["Massive Attack\x00Safe from Harm - 2012 Mix/Master"]: "Safe From Harm",
  ["Massive Attack\x00Unfinished Sympathy - 2012 Mix/Master"]: "Unfinished Sympathy",
  ["Massive Attack\x00Safe From Harm (with Deborah Miller)"]: "Safe From Harm",
  ["Massive Attack\x00Unfinished Sympathy (with Deborah Miller)"]: "Unfinished Sympathy",
  ["Massive Attack\x00Teardrop (with Dot Allison)"]: "Teardrop",
  ["Massive Attack\x00Angel (with Horace Andy)"]: "Angel",
  // God Is an Astronaut (Fuad 2026-09-06): printed titles
  ["God Is an Astronaut\x00Postmortem"]: "Post Mortem",
  ["God Is an Astronaut\x00Fall From Stars"]: "Fall From the Stars",
  // Anthrax (Fuad 2026-09-11): variant rows fold onto the song; scrobble cover tags dropped (the sleeves print plain titles)
  ["Anthrax\x00Panic (Live In Studio)"]: "Panic",
  ["Anthrax\x00Safe Home Acoustic (Bonustrack)"]: "Safe Home",
  ["Anthrax\x00Safe Home Acoustic (Bonustrack"]: "Safe Home", // last.fm truncates the scrobbled title
  ["Anthrax\x00We're A Happy Family (Bonustra"]: "We're A Happy Family",
  ["Anthrax\x00Belly Of The Beast [Live]"]: "Belly of the Beast",
  ["Anthrax\x00Keep It In The Family [Live]"]: "Keep It in the Family",
  ["Anthrax\x00I'm The Man '91"]: "I'm The Man",
  ["Anthrax\x00I'm The Man (Censored)"]: "I'm The Man",
  ["Anthrax\x00Potters Field (Remix)"]: "Potter's Field",
  ["Anthrax\x00Fueled (remix)"]: "Fueled",
  ["Anthrax\x00Only (remix)"]: "Only",
  ["Anthrax\x00Black Lodge (Tremolo mix)"]: "Black Lodge",
  ["Anthrax\x00We're A Happy Family (Bonustrack)"]: "We're A Happy Family",
  ["Anthrax\x00Protest And Survive (Varukers Cover)"]: "Protest and Survive",
  ["Anthrax\x00Pipeline (The Ventures Cover)"]: "Pipeline",
  // Arch Enemy (Fuad 2026-09-11): live / '99 / duplicate rows fold onto the song
  ["Arch Enemy\x00Taking Back My Soul (live)"]: "Taking Back My Soul",
  ["Arch Enemy\x00Blood On Your Hands (live)"]: "Blood On Your Hands",
  ["Arch Enemy\x00Heart of Darkness (live in Paris 2004) (bonus track)"]: "Heart of Darkness",
  ["Arch Enemy\x00Bridge of Destiny (live in paris 2004) (bonus track)"]: "Bridge Of Destiny",
  ["Arch Enemy\x00Bridge Of Destiny (live)"]: "Bridge Of Destiny",
  ["Arch Enemy\x00Bass Intro/Tears of the Dead (Live)"]: "Tears Of The Dead",
  ["Arch Enemy\x00Beast Of Man (Live)"]: "Beast Of Man",
  ["Arch Enemy\x00Diva Satanica (live)"]: "Diva Satanica",
  ["Arch Enemy\x00The Immortal (live)"]: "The Immortal",
  ["Arch Enemy\x00The Immortal (Live In Japan '99)"]: "The Immortal",
  ["Arch Enemy\x00Silverwing (Live In Japan '99)"]: "Silverwing",
  ["Arch Enemy\x00Dead Inside (Live In Japan '99)"]: "Dead Inside",
  ["Arch Enemy\x00Bury Me an Angel (Live)"]: "Bury Me an Angel",
  ["Arch Enemy\x00Angelclaw (Live in Japan '99)"]: "Angelclaw",
  ["Arch Enemy\x00Pilgrim (Live In Japan '99)"]: "Pilgrim",
  ["Arch Enemy\x00Fields Of Desolation '99"]: "Fields of Desolation",
  ["Arch Enemy\x00The Oath"]: "The Oath (Kiss cover)", // the plain Kovered row is the same recording
};
// whole album rows scrobbled under the wrong artist → [artist, album] (Fuad 2026-09-06)
const ARTIST_ALBUM_REMAP = {
  // library fix 2026-12-30 (facts pass): advance singles of the two albums
  ["Stain The Canvas\x00Anima"]: ["Stain The Canvas", "God Made Hell"],
  ["Stain The Canvas\x00Hell Made Me"]: ["Stain The Canvas", "God Made Hell"],
  ["Stain The Canvas\x00Seal My Soul"]: ["Stain The Canvas", "Honey Rot"],
  // library fix 2026-12-29 (facts pass): tracks 1 and 2 of the EP Two
  ["Sleep Token\x00Calcutta"]: ["Sleep Token", "Two"],
  ["Sleep Token\x00Nazareth"]: ["Sleep Token", "Two"],
  // library fix 2026-12-29 (facts pass): release titles as published
  ["Crossfaith\x00soul seeker"]: ["Crossfaith", "Soul Seeker"],
  ["Crossfaith\x00THE DREAM,THE SPACE"]: ["Crossfaith", "The Dream, The Space"],
  ["Crossfaith\x00Zion EP"]: ["Crossfaith", "Zion"],
  // library fix 2026-12-28 (facts pass): the 2025 remix EP and its singles (the parenthesised names were being merged into the 2024 album and single)
  ["Becko\x00RAGE (RMX)"]: ["Becko", "RAGE: THE REMIXES"],
  ["Becko\x00RAGE (THE REMIXES)"]: ["Becko", "RAGE: THE REMIXES"],
  ["Becko\x00SERIAL EXPERIMENTS BRAIN (RMX)"]: ["Becko", "RAGE: THE REMIXES"],
  ["Dream State\x00bloom"]: ["Dream State", "Bloom"],
  // library fix 2026-12-28 (facts pass): album titles in one spelling
  ["Kat\x00Róże Miłości Najchetniej Przyjmują Się Na Grobach"]: ["Kat", "Róże Miłości Najchętniej Przyjmują Się Na Grobach"],
  ["Emigrate\x00Silent so long"]: ["Emigrate", "Silent So Long"],
  // library fix 2026-12-28 (facts pass): a film soundtrack that carries an album track
  ["Orgy\x00Valentine"]: ["Orgy", "Vapor Transmission"],
  // Puscifer (2026-12-28): an advance single name for the 2023 remix album
  ["Puscifer\x00Postulous (Re-Imagined by Phantogram)"]: ["Puscifer", "Existential Reckoning: Re-Wired"],
  // Black River (2026-12-28): the 2009 album under one title
  ["Black River\x00Black And Roll"]: ["Black River", "Black'n'Roll"],
  ["Black River\x00Black'N'Roll"]: ["Black River", "Black'n'Roll"],
  // Stone Sour (2026-12-28): one spelling per album
  ["Stone Sour\x00Stone Sour (Rerelease)"]: ["Stone Sour", "Stone Sour"],
  ["Stone Sour\x00Come What May"]: ["Stone Sour", "Come What(ever) May"],
  ["Stone Sour\x00House of Gold and Bones"]: ["Stone Sour", "House of Gold & Bones Part 1"],
  ["Stone Sour\x00House Of Gold & Bones, Part 1"]: ["Stone Sour", "House of Gold & Bones Part 1"],
  ["Stone Sour\x00House of Gold Bones Part 1"]: ["Stone Sour", "House of Gold & Bones Part 1"],
  ["Stone Sour\x00House of Gold Bones Part 2"]: ["Stone Sour", "House of Gold & Bones Part 2"],
  // PhaseOne (2026-12-27): the four songs of the 2023 EP and one of the 2020 EP were scrobbled under their own names; storefront suffix off Stepan Pantera
  ["PhaseOne\x00Gangrene"]: ["PhaseOne", "PhaseOne x UNFD"],
  ["PhaseOne\x00Icarus"]: ["PhaseOne", "PhaseOne x UNFD"],
  ["PhaseOne\x00Eyes Wide Shut"]: ["PhaseOne", "PhaseOne x UNFD"],
  ["PhaseOne\x00World Unknown"]: ["PhaseOne", "PhaseOne x UNFD"],
  ["PhaseOne\x00Hanging By A Thread"]: ["PhaseOne", "Dead Line EP"],
  ["хейтспіч & Alex Yarmak\x00Stepan Pantera - Single"]: ["хейтспіч & Alex Yarmak", "Stepan Pantera"],
  // Faith No More (2026-12-26): the official album titles; three spellings of the 1995 album and two of the 2003 best-of
  ["Faith No More\x00King For A Day , Fool For A Lifetime"]: ["Faith No More", "King for a Day... Fool for a Lifetime"],
  ["Faith No More\x00King for a Day, Fool for a Lifetime"]: ["Faith No More", "King for a Day... Fool for a Lifetime"],
  ["Faith No More\x00King for a Day, Fool for a Lifetime (2016 Remaster)"]: ["Faith No More", "King for a Day... Fool for a Lifetime"],
  ["Faith No More\x00This Is It, The Best Of"]: ["Faith No More", "This Is It: The Best of Faith No More"],
  // Steven Wilson (2026-12-25): the album title carries its three full stops on the release
  ["Steven Wilson\x00Hand Cannot Erase"]: ["Steven Wilson", "Hand. Cannot. Erase."],
  ["Steven Wilson\x00Hand Cannot Erase (Deluxe Edition)"]: ["Steven Wilson", "Hand. Cannot. Erase."],
  ["Onslaught\u0000Force"]: ["Onslaught", "The Force"],
  // Marilyn Manson (Fuad 2026-09-11): the John Wick soundtrack row was scrobbled under a feat. artist string
  ["Marilyn Manson feat Tyler Bates\u0000"]: ["Marilyn Manson", ""],
  // two J-pop tracks scrobbled under Pendulum; real artist not established, parked under the album name
  ["Pendulum\x00the Best of Smile"]: ["the Best of Smile", ""],
  // Massive Attack (Fuad 2026-09-07): one score under two titles — the 2004 Danny the Dog CD and its 2005 US edition Unleashed — folded to the film's own title
  ["Massive Attack\x00Danny The Dog - OST"]: ["Massive Attack", "Danny the Dog"],
  ["Massive Attack\x00Unleashed"]: ["Massive Attack", "Danny the Dog"],
  // Black Light Burns (Fuad 2026-09-07): two scrobbles landed on the clean edition of Cruel Melody and showed as a second album — folded into the record
  ["Black Light Burns\x00Cruel Melody (Clean)"]: ["Black Light Burns", "Cruel Melody"],
  // alt-J (Fuad 2026-09-21, "let's split those alts"): two rows scrobbled as ARTIST "ALT",
  // TRACK "J (∆) Breezeblocks" — the hyphen in "alt-J (∆)" split the name at scrobble
  // time (2013-05-20 + 2016-08-01), and the ALT→Alt. spelling fold then dragged both alt-J
  // plays into the Australian metalcore band as its phantom 2013 debut. Raw "ALT" occurs on
  // exactly these two rows in the whole CSV, so the empty-album key is safe.
  ["ALT\x00"]: ["alt-J", "An Awesome Wave"],
};
function fixRow(artist, album, track) {
  [artist, album, track] = fixUnknown(artist, album, track);
  const aa = ARTIST_ALBUM_REMAP[artist + "\x00" + album]; if (aa) { artist = aa[0]; album = aa[1]; }
  const tr = TRACK_REMAP[artist + "\x00" + album + "\x00" + track] || TRACK_REMAP[artist + "\x00" + track]; if (tr) track = tr;
  const m = ALBUM_REMAP[artist + "\x00" + album]; if (m && m[track]) album = m[track];
  return [artist, cleanAlbum(album), track];
}
const rowOf = (t) => { const artist = (t.artist && (t.artist["#text"] || t.artist.name)) || "", album = (t.album && t.album["#text"]) || "", track = t.name || "", uts = t.date ? +t.date.uts : 0; const [a, al, tr] = fixRow(artist, album, track); return { uts, artist: a, album: al, track: tr }; };
const lineOf = (s) => [s.artist, s.album, s.track, fmtUTC(s.uts)].map(csvEsc).join(",");

// page through user.getrecenttracks; from=0 → entire history. Returns {rows, total}.
async function pull(from) {
  const out = []; let page = 1, totalPages = 1, total = 0;
  do {
    const q = `https://ws.audioscrobbler.com/2.0/?method=user.getrecenttracks&user=${USER}&api_key=${KEY}&format=json&limit=200&page=${page}` + (from ? `&from=${from}` : "");
    const j = await getRetry(q);
    if (j && j.error) throw new Error(`last.fm error ${j.error}: ${j.message}`);
    const rt = j && j.recenttracks, tr = rt && rt.track, arr = Array.isArray(tr) ? tr : tr ? [tr] : [];
    if (rt && rt["@attr"]) { totalPages = +rt["@attr"].totalPages || 1; total = +rt["@attr"].total || 0; }
    for (const t of arr) { if (t["@attr"] && t["@attr"].nowplaying) continue; const r = rowOf(t); if (r.uts) out.push(r); }
    if (page % 100 === 0) console.log(`  …page ${page}/${totalPages}`);
    page++; if (page <= totalPages) await sleep(280);
  } while (page <= totalPages);
  return { rows: out, total };
}

function writeFull(rows) {
  rows.sort((a, b) => b.uts - a.uts);   // newest-first, like the export
  fs.writeFileSync(CSV, rows.map(lineOf).join("\n") + "\n", "utf8");
}

// --fixcsv: apply the data overrides (fixUnknown) to the CSV we already have, in place — no network.
// Durable because the same fix also runs on every pull via rowOf.
if (process.argv.includes("--fixcsv")) {
  const lines = fs.readFileSync(CSV, "utf8").split(/\r?\n/).filter(l => l.trim());
  let changed = 0;
  const out = lines.map(l => {
    const p = parseLine(l), [a, al, tr] = fixRow(p[0], p[1], p[2]);
    if (a !== p[0] || al !== p[1] || tr !== p[2]) { changed++; return [a, al, tr, p[3]].map(csvEsc).join(","); }
    return l;
  });
  fs.writeFileSync(CSV, out.join("\n") + "\n", "utf8");
  console.log(`fixcsv: rewrote ${changed} rows in place`);
  process.exit(0);
}

(async () => {
  const full = process.argv.includes("--full");
  const raw = fs.existsSync(CSV) ? fs.readFileSync(CSV, "utf8") : "";
  const lines = raw.split(/\r?\n/).filter(l => l.trim());

  if (full || !lines.length) {
    console.log(full ? "full re-pull requested…" : "no CSV — full pull…");
    const { rows, total } = await pull(0);
    writeFull(rows);
    console.log(`full pull: wrote ${rows.length} scrobbles (last.fm total ${total})`);
    return;
  }

  // forward delta from the newest dated row
  let maxMs = 0; const recentKeys = new Set(), WINDOW = 3 * 86400e3;
  const parsed = lines.map(l => { const p = parseLine(l); const m = /^(\d{2}) (\w{3}) (\d{4}) (\d{2}):(\d{2})$/.exec(p[3] || ""); return { p, ms: m ? Date.UTC(+m[3], MIDX[m[2]], +m[1], +m[4], +m[5]) : null }; });
  for (const x of parsed) if (x.ms && x.ms > maxMs) maxMs = x.ms;
  for (const x of parsed) if (x.ms && x.ms >= maxMs - WINDOW) recentKeys.add(x.p[0] + " " + x.p[2] + " " + x.p[3]);
  const from = maxMs ? Math.floor(maxMs / 1000) : 0;
  console.log(`newest in CSV: ${maxMs ? new Date(maxMs).toISOString() : "—"} · delta since…`);

  const { rows, total } = await pull(from);
  const fresh = [];
  for (const r of rows) { const key = r.artist + " " + r.track + " " + fmtUTC(r.uts); if (recentKeys.has(key)) continue; recentKeys.add(key); fresh.push(r); }
  if (fresh.length) {
    fresh.sort((a, b) => a.uts - b.uts);
    fs.appendFileSync(CSV, (raw.endsWith("\n") ? "" : "\n") + fresh.map(lineOf).join("\n") + "\n", "utf8");
    console.log(`appended ${fresh.length} new scrobbles · CSV now ${lines.length + fresh.length} rows`);
  } else console.log("no new scrobbles to append.");

  // self-heal: if the CSV is still materially short of last.fm's total, history is incomplete → full re-pull
  const nowRows = lines.length + fresh.length;
  if (total && total - nowRows > DRIFT_TOL) {
    console.log(`CSV ${nowRows} vs last.fm ${total} (short ${total - nowRows}) → full re-pull to repair history…`);
    const all = await pull(0);
    writeFull(all.rows);
    console.log(`full re-pull: wrote ${all.rows.length} scrobbles (last.fm total ${all.total})`);
  }
})().catch(e => {
  // 2026-12-02: last.fm gated the whole user.* API behind a Pro subscription for this key
  // (error 33, Pro Required). A gated API must not block the site build: skip the sync and
  // let the pipeline run on the existing CSV. Every other failure stays fatal.
  if (/Pro Required/i.test(e.message)) { console.error("last.fm API gated (Pro Required) -- skipping scrobble sync, building with the existing CSV. " + e.message); process.exit(0); }
  console.error(e); process.exit(1);
});
