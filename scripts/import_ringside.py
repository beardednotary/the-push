"""Build The Push game data from the Ringside Wrestling Archive (Kaggle, CC0).

    python scripts/fetch_ringside.py          # once: downloads to data/raw/ringside
    python scripts/import_ringside.py         # writes data/generated/*

Outputs
    data/generated/ring.json    criteria + wrestler pool for the Immaculate Ring
    data/generated/trivia.json  question bank for the Daily Five
    data/generated/REPORT.md    counts and spot-check lists; read it after every import
    data/generated/fact_check.csv  the guesses worth a human look, best-known wrestlers first

Curation (the Google Sheet tabs, exported as CSV) lives in data/curation/:
    merges.csv  one person split across several dataset ids or ring names
    tags.csv    facts the dataset lacks (AEW titles, Hall of Fame, ...) or gets wrong
    questions.csv  community trivia; only rows with "approved" set are used
    covers.csv  WWE SmackDown! / 2K cover stars (from Wikipedia's WWE 2K article; not a sheet tab)

Stipulations (ladder, cage, Hell in a Cell) also come from Wikipedia's PPV results
(scripts/fetch_ppv_results.py), since the archive files some of those matches as plain ones.

    python scripts/import_ringside.py --no-cagematch
builds the same files from Wikipedia, Wikidata and curation only, without the archive
(scripts/import_open.py; writes to data/generated/no-cagematch/). See docs/data-independence.md.
"""
import collections
import csv
import json
import pathlib
import random
import re
import unicodedata
import sys
import zlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
RAW = pathlib.Path(ARGS[0]) if ARGS else ROOT / "data/raw/ringside"
OUT = ROOT / "data/generated"
CUR = ROOT / "data/curation"
# (check, wrestler names, claim, evidence): what the import guessed rather than read, for fact_check.csv
CHECKS = []

# The archive's 2025-06+ scrape files thousands of indie shows under the major
# promotions. Before this date events are trusted; after it, only events whose
# name looks like that promotion's own programming are kept.
TRUST_UNTIL = "2025-06-01"
SHOW_PATTERNS = {
    "WWE": r"^(WWE |WWF |Monday Night Raw|Raw\b|SmackDown|Friday Night SmackDown|Main Event|Saturday Night.s Main Event|WrestleMania|Royal Rumble|SummerSlam|Survivor Series|Money in the Bank|Elimination Chamber|Night of Champions|Crown Jewel|Clash in Paris|Backlash|Wrestlepalooza|Evolution|King and Queen of the Ring)",
    "AEW": r"^(AEW |Dynamite|Collision|Rampage|All In|All Out|Double or Nothing|Revolution|Full Gear|Forbidden Door|Dynasty|Worlds End|WrestleDream|Grand Slam|Fight for the Fallen|Fyter Fest|Battle of the Belts)",
    "NXT": r"^(NXT|WWE NXT)",
    "TNA": r"^(TNA|Impact|iMPACT|Bound for Glory|Slammiversary|Hard To Kill|Rebellion|Genesis|Sacrifice|Against All Odds|Victory Road)",
}
# WCW and ECW events after the sales are WWF "Invasion" shows, not the real thing
PROMO_UNTIL = {"WCW": "2001-03-27", "ECW": "2001-04-05"}
# Fragments left by splitting "Ted DiBiase, Jr." style names; never real people.
JUNK_NAMES = {"Jr.", "Jr", "Sr.", "Sr"}
MIN_PROMO_MATCHES = 1  # one match counts, like "played for" on Immaculate Grid
# ...but a wrestler with only one or two matches for a promotion needs one of them on that
# promotion's own TV or PPV, so a co-promoted indie show filed under it (the 1996 Ilio DiPaolo
# Memorial under WCW) doesn't make someone a WCW wrestler. Three or more matches always count.
SURE_PROMO_MATCHES = 3
# Matched against the event name with the promotion prefix stripped ("WCW Nitro" -> "Nitro"),
# since the archive prefixes everything it files under a promotion, indie shows included.
BRANDED = {
    "WWE": r"^(Raw|Monday Night Raw|SmackDown|Friday Night SmackDown|Main Event|Superstars|Wrestling Challenge|Prime Time|Heat|Sunday Night Heat|Jakked|Shotgun|Velocity|Tuesday Night Titans|Championship Wrestling|All.?Star Wrestling|Livewire|Saturday Night|Live|SuperShow|Tribute to the Troops|WrestleMania|Royal Rumble|SummerSlam|Survivor Series|In Your House)",
    "NXT": r"^(NXT|TV\b|TakeOver|Stand & Deliver|Vengeance Day|Deadline|Level Up|Arrival|Heatwave|Gold Rush|Spring Breakin|Roadblock|New Year's Evil|No Mercy|Battleground|Halloween Havoc|Great American Bash)",
    "AEW": r"^(Dynamite|Dark|Elevation|Collision|Rampage|All In|All Out|Double or Nothing|Revolution|Full Gear|Forbidden Door|Dynasty|Worlds End|WrestleDream|Grand Slam|Fight for the Fallen|Fyter Fest|Battle of the Belts|Beach Break|Holiday Bash|Winter is Coming|Fight for the Fallen|Road Rager|Quake by the Lake|Battle of the Belts)",
    "TNA": r"^(Impact|iMPACT|Xplosion|Before the Impact|Xplosion|Bound for Glory|Slammiversary|Hard To Kill|Rebellion|Genesis|Sacrifice|Against All Odds|Victory Road|Lockdown|Destination X|Final Resolution|Turning Point|No Surrender|Hardcore Justice|Unbreakable|Hard Justice|Weekly PPV|One Night Only)",
    "WCW": r"^(Nitro|Thunder|Saturday Night|Worldwide|Main Event|Pro\b|Power Hour|Clash of the Champions|Starrcade|Halloween Havoc|Slamboree|SuperBrawl|Bash at the Beach|Great American Bash|Fall Brawl|Uncensored|Spring Stampede|Road Wild|Souled Out|World War 3|Mayhem|Sin\b|New Blood|Greed|Capital Combat|Beach Blast|Chi-Town Rumble|WrestleWar)",
    "ECW": r"^(Hardcore TV|Heat ?Wave|November to Remember|Guilty as Charged|Barely Legal|Living Dangerously|Wrestlepalooza|Hardcore Heaven|CyberSlam|Anarchy Rulz|Massacre on 34th|Holiday Hell|Born to be Wired|Ultimate Jeopardy|When Worlds Collide|Hostile City Showdown|The Night the Line Was Crossed|on Sci Fi|on TNN)",
}
MIN_POOL_MATCHES = 15
NXT_SINCE = "2012-06-01"  # NXT became WWE's developmental brand; "Never in NXT" looks at WWE careers from here on
WELL_KNOWN_POP = 150  # the grid's answer pool (src/lib/ring.ts)
# States, factions and the crossover splits only become criteria with this many well-known names
MIN_WELL_KNOWN = 8
US_STATES = {
    "Alabama": "AL", "Alaska": "AK", "Arizona": "AZ", "Arkansas": "AR", "California": "CA", "Colorado": "CO",
    "Connecticut": "CT", "Delaware": "DE", "Florida": "FL", "Georgia": "GA", "Hawaii": "HI", "Idaho": "ID",
    "Illinois": "IL", "Indiana": "IN", "Iowa": "IA", "Kansas": "KS", "Kentucky": "KY", "Louisiana": "LA",
    "Maine": "ME", "Maryland": "MD", "Massachusetts": "MA", "Michigan": "MI", "Minnesota": "MN", "Mississippi": "MS",
    "Missouri": "MO", "Montana": "MT", "Nebraska": "NE", "Nevada": "NV", "New Hampshire": "NH", "New Jersey": "NJ",
    "New Mexico": "NM", "New York": "NY", "North Carolina": "NC", "North Dakota": "ND", "Ohio": "OH", "Oklahoma": "OK",
    "Oregon": "OR", "Pennsylvania": "PA", "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD",
    "Tennessee": "TN", "Texas": "TX", "Utah": "UT", "Vermont": "VT", "Virginia": "VA", "Washington": "WA",
    "West Virginia": "WV", "Wisconsin": "WI", "Wyoming": "WY",
}
# criterion id -> (label, as said in "Was a member of ...")
FACTIONS = {
    "nwo": ("nWo", "the nWo"),
    "dx": ("D-Generation X", "D-Generation X"),
    "horsemen": ("Four Horsemen", "the Four Horsemen"),
    "evolution": ("Evolution", "Evolution"),
    "shield": ("The Shield", "The Shield"),
    "judgmentDay": ("Judgment Day", "The Judgment Day"),
    "bulletClub": ("Bullet Club", "Bullet Club"),
    "elite": ("The Elite", "The Elite"),
    "innerCircle": ("Inner Circle", "the Inner Circle"),
    "hartFoundation": ("Hart Foundation", "the Hart Foundation"),
    "nexus": ("Nexus", "the Nexus"),
    "wyatt": ("Wyatt Family", "the Wyatt Family"),
    "bloodline": ("The Bloodline", "The Bloodline"),
    "ministry": ("Ministry of Darkness", "the Ministry of Darkness"),
    "undisputedEra": ("Undisputed Era", "the Undisputed Era"),
    "lij": ("Los Ingobernables", "Los Ingobernables de Japón"),
}
# Every faction a wrestler was in, for Wrestling Wordle's faction clue (src/lib/wordle.ts), most
# famous first: a guess shows its first one. Only the grid ids above can become grid squares.
WORDLE_FACTIONS = [
    ("horsemen", "Four Horsemen"), ("nwo", "nWo"), ("dx", "DX"), ("bloodline", "Bloodline"), ("shield", "The Shield"),
    ("evolution", "Evolution"), ("judgmentDay", "Judgment Day"), ("bulletClub", "Bullet Club"), ("elite", "The Elite"),
    ("nexus", "Nexus"), ("wyatt", "Wyatt Family"), ("ministry", "Ministry"), ("hartFoundation", "Hart Foundation"),
    ("corporation", "Corporation"), ("nation", "Nation"), ("authority", "The Authority"),
    ("newDay", "New Day"), ("undisputedEra", "Undisputed Era"), ("innerCircle", "Inner Circle"),
    ("hurtBusiness", "Hurt Business"), ("darkOrder", "Dark Order"), ("bcc", "BCC"), ("jas", "JAS"),
    ("pinnacle", "Pinnacle"), ("lij", "Ingobernables"), ("chaos", "Chaos"), ("suzukiGun", "Suzuki-gun"),
    ("unitedEmpire", "United Empire"), ("heenanFamily", "Heenan Family"), ("milliondollar", "Million Dollar"),
    ("dungeonOfDoom", "Dungeon of Doom"), ("dangerousAlliance", "Dangerous Alliance"), ("brood", "The Brood"),
    ("rightToCensor", "RTC"), ("legacyStable", "Legacy"), ("spiritSquad", "Spirit Squad"),
    ("ses", "SES"), ("corre", "The Corre"), ("mainEventMafia", "Main Event Mafia"),
    ("fortune", "Fortune"), ("immortal", "Immortal"), ("acesEights", "Aces & Eights"), ("mexicools", "Mexicools"),
    ("imperium", "Imperium"), ("retribution", "Retribution"), ("diamondMine", "Diamond Mine"),
    ("alphaAcademy", "Alpha Academy"), ("houseOfBlack", "House of Black"), ("donCallis", "Callis Family"),
    ("deathTriangle", "Death Triangle"), ("kingdom", "The Kingdom"), ("damageCtrl", "Damage CTRL"),
    ("legado", "Legado"), ("wyattSicks", "Wyatt Sicks"), ("lwo", "LWO"),
    ("filthyAnimals", "Filthy Animals"), ("club", "The Club"), ("flock", "The Flock"),
    ("leagueOfNations", "League of Nations"), ("pride", "The Pride"),
]
FACTION_RANK = {fid: i for i, (fid, _) in enumerate(WORDLE_FACTIONS)}
FACS = collections.defaultdict(set)  # root -> faction ids, filled by add_name_lists
# a team linked as one article on a member list
FACTION_TEAMS = {"The Young Bucks": ["Matt Jackson", "Nick Jackson"]}
# short forms of a real first name that still count as the real name (Randy Orton is Randal Orton)
NICKNAMES = {
    "randal": ("randy",), "randall": ("randy",), "randolph": ("randy",), "michael": ("mike", "mick"),
    "matthew": ("matt",), "jeffrey": ("jeff",), "jeffery": ("jeff",), "christopher": ("chris",), "david": ("dave",),
    "james": ("jim", "jimmy"), "robert": ("rob", "bob", "bobby"), "william": ("bill", "billy", "will"),
    "thomas": ("tom", "tommy"), "joseph": ("joe", "joey"), "daniel": ("dan", "danny"), "theodore": ("ted",),
    "nicholas": ("nick",), "richard": ("rick", "ricky", "dick"), "steven": ("steve",), "stephen": ("steve",),
    "anthony": ("tony",), "ronald": ("ron", "ronnie"), "donald": ("don",), "samuel": ("sam", "sammy"),
    "zachary": ("zack", "zach"), "alexander": ("alex",), "kenneth": ("ken", "kenny"), "lawrence": ("larry",),
    "andrew": ("andy", "drew"), "gregory": ("greg",), "peter": ("pete",), "edward": ("ed", "eddie"),
    "jonathan": ("jon",), "johnathan": ("jon",), "timothy": ("tim",), "terrance": ("terry",), "terrence": ("terry",),
    "charles": ("charlie", "chuck"), "frederick": ("fred",), "douglas": ("doug",), "gerald": ("jerry",),
    "jerome": ("jerry",), "raymond": ("ray",), "patrick": ("pat",), "rebecca": ("becky",), "jessica": ("jess",),
    "katherine": ("kathy", "kate"), "elizabeth": ("liz", "beth"), "victoria": ("vicky",), "nicole": ("nikki",),
}
# one-word display names that aren't really a single ring name (initials, a first name only)
NOT_SINGLE = {"AJ", "Billy", "Chuck", "Blake", "JBL", "MJF", "MVP", "TJP", "JTG", "DDP"}

WHC_REVIVED = "2023-01-01"  # WWE's World Heavyweight Championship came back in 2023 (first champion: Seth Rollins)
TITLE_GROUPS = {
    "wweChamp": {"WWWF World Heavyweight Title", "WWF World Heavyweight Title", "WWF Undisputed Title",
                 "WWE Championship", "WWE World Heavyweight Championship", "Undisputed WWE Championship",
                 "WWE World Championship"},  # the archive's name for the WWE Championship of 2016-19 (AJ Styles to Kofi)
    "whc": {"World Heavyweight Championship (WWE)"},
    "universal": {"WWE Universal Championship"},
    "wcwChamp": {"WCW World Heavyweight Title", "WCW International World Heavyweight Championship"},
    "ecwChamp": {"ECW World Heavyweight Title"},
    "ic": {"WWF Intercontinental Title", "WWE Intercontinental Championship"},
    "us": {"WCW United States Title", "WWE United States Championship"},
    "tv": {"WCW World Television Title", "ECW World Television Title"},
    "cruiser": {"WCW Cruiserweight Championship", "WWF Light Heavyweight Title", "WWF Cruiserweight Title",
                "WWE Cruiserweight Title", "NXT Cruiserweight Championship"},
    "hardcore": {"WWF Hardcore Title", "WWE Hardcore Title", "WCW Hardcore Title"},
    "european": {"WWF European Title", "WWE European Championship"},
    "nxtChamp": {"NXT Championship"},
    "twentyFourSeven": {"WWE 24/7 Title"},
}

# id, group, family (a cell never pairs two criteria of one family), label, detail
CRITERIA = [
    ("wwe", "promotion", "wwe", "WWF / WWE", "Wrestled on the WWF/WWE main roster (Raw, SmackDown, PPVs). NXT alone doesn't count."),
    ("nxt", "promotion", "nxt", "NXT", "Wrestled for NXT."),
    ("wcw", "promotion", "wcw", "WCW", "Wrestled for WCW before it was sold in March 2001."),
    ("ecw", "promotion", "ecw", "ECW", "Wrestled for the original ECW (1992-2001)."),
    ("tna", "promotion", "tna", "TNA / Impact", "Wrestled for TNA / Impact."),
    ("aew", "promotion", "aew", "AEW", "Wrestled for AEW."),
    ("wweChamp", "title", "wwe", "WWE Champion", "Held the WWF/WWE Championship."),
    ("whc", "title", "wwe", "World Heavy­weight Champ",  # soft hyphen: breaks cleanly in narrow pads
      "Held WWE's World Heavyweight Championship, the 2002-13 'big gold belt' or the 2023- title. Not the WWE Championship."),
    ("universal", "title", "wwe", "Universal Champion", "Held the WWE Universal Championship."),
    ("wcwChamp", "title", "wcw", "WCW World Champion", "Held the WCW World Heavyweight Championship."),
    ("ecwChamp", "title", "ecw", "ECW World Champion", "Held the ECW World Heavyweight Championship (any era)."),
    ("aewChamp", "title", "aew", "AEW World Champion", "Held the AEW World Championship."),
    ("ic", "title", "wwe", "IC Champion", "Held the WWF/WWE Intercontinental Championship."),
    ("us", "title", "us", "U.S. Champion", "Held the United States Championship, in WCW or WWE."),
    ("tv", "title", "tv", "WCW/ECW TV Champ", "Held the WCW World Television or ECW World Television title. Other mid-card belts don't count."),
    ("cruiser", "title", "cruiser", "Cruiser Champ", "Held a WCW/WWF/WWE/NXT Cruiserweight or Light Heavyweight title."),
    ("hardcore", "title", "hardcore", "Hardcore Champion", "Held a WWF/WWE or WCW Hardcore title."),
    ("european", "title", "wwe", "European Champion", "Held the WWF/WWE European Championship."),
    ("nxtChamp", "title", "nxt", "NXT Champion", "Held the NXT Championship."),
    ("twentyFourSeven", "title", "wwe", "24/7 Champion", "Held the WWE 24/7 Championship."),
    ("tag", "title", "tag", "Tag Team Champion", "Held any tag team title in WWE, WCW, ECW, NXT, TNA or AEW. NXT, Raw and SmackDown tag titles all count."),
    ("womens", "title", "womens", "Women's Champion", "Held any singles women's title in WWE or NXT, including the Divas title."),
    ("rumble", "accolade", "rumble", "Rumble Winner", "Won a Royal Rumble match (men's or women's)."),
    ("wmMain", "accolade", "wm", "WM Main Event", "Was in the final match of a WrestleMania night."),
    ("aewPpvMain", "accolade", "aew", "AEW PPV Main Event", "Was in the final match of an AEW pay-per-view."),
    ("hiac", "match", "hiac", "Hell in a Cell", "Wrestled inside Hell in a Cell."),
    ("cage", "match", "cage", "Steel Cage", "Wrestled in a steel cage match (not Hell in a Cell)."),
    ("ladder", "match", "ladder", "Ladder / TLC", "Wrestled in a ladder or TLC match."),
    ("marathon", "match", "marathon", "30-Minute Singles Match", "Wrestled a singles match lasting 30+ minutes."),
    ("d1980s", "era", "era", "Wrestled in the '80s", "Has 3+ recorded major-promotion matches in 1980-89."),
    ("d1990s", "era", "era", "Wrestled in the '90s", "Has 3+ recorded major-promotion matches in 1990-99."),
    ("d2000s", "era", "era", "Wrestled in the 2000s", "Has 3+ recorded major-promotion matches in 2000-09."),
    ("d2010s", "era", "era", "Wrestled in the 2010s", "Has 3+ recorded major-promotion matches in 2010-19."),
    ("d2020s", "era", "era", "Wrestled in the 2020s", "Has 3+ recorded major-promotion matches in 2020-."),
    # Beyond the ring (from Wikidata, matched by name; gaps get patched in the tags sheet)
    ("actor", "life", "actor", "Actor", "Has acted in film or TV (Wikidata lists them as an actor)."),
    ("music", "life", "music", "Musician", "Has worked as a singer, rapper or musician."),
    ("combat", "life", "combat", "MMA or Boxing", "Has fought as an MMA fighter or boxer."),
    ("amateur", "life", "amateur", "Amateur Wrestler", "Competed in amateur (scholastic, collegiate or Olympic-style) wrestling."),
    ("olympian", "life", "olympian", "Olympian", "Competed at the Olympic Games, in any sport."),
    ("profootball", "life", "football", "Pro Football", "Signed with an NFL, CFL or AFL team, even if cut before the season."),
    ("college", "life", "college", "College Athlete", "Played on an NCAA college team (football, basketball and so on)."),
    ("strength", "life", "strength", "Strength Athlete", "Competed as a bodybuilder, powerlifter, weightlifter or strongman."),
    # Where they're from. The born* ids predate the nationality wording; frozen daily cards
    # in Redis store criterion ids, so they stay.
    ("bornCA", "place", "born", "Canadian", "Born in Canada or holds Canadian citizenship."),
    ("bornJP", "place", "born", "Japanese", "Born in Japan or holds Japanese citizenship."),
    ("bornMX", "place", "born", "Mexican", "Born in Mexico or holds Mexican citizenship."),
    ("bornUK", "place", "born", "British", "Born in the UK or holds British citizenship."),
    ("bornAbroad", "place", "born", "Born Outside the US", "Born anywhere other than the United States."),
    *[(f"state{code}", "place", "born", f"Born in {state}", f"Born in {state}.") for state, code in sorted(US_STATES.items())],
    ("family", "life", "family", "Wrestling Family", "Parent, child or sibling was also a pro wrestler."),
    # Names
    ("singleName", "name", "name", "Single Name", "Goes by one name, like Kane, Bayley or Sting. A leading \"The\" doesn't count."),
    ("realName", "name", "name", "Uses Real Name", "Wrestles under their real first and last name, like Randy Orton or John Cena."),
    # Careers that cross over
    ("neverNxt", "promotion", "nxt", "Never in NXT", f"Wrestled on WWE's main roster in {NXT_SINCE[:4]} or later, but never in NXT."),
    ("aewWwe", "promotion", "crossover", "AEW and WWE", "Wrestled for both AEW and the WWE main roster."),
    ("wweToAew", "promotion", "crossover", "WWE, Then AEW", "Wrestled for WWE first, then later for AEW."),
    ("aewToWwe", "promotion", "crossover", "AEW, Then WWE", "Wrestled for AEW first, then later for WWE."),
    ("cover", "accolade", "cover", "2K Cover Star", "Was on the standard cover of a WWE SmackDown! or WWE 2K video game."),
    # Factions (Wikipedia member lists; scripts/fetch_factions.py). Any version of the group counts.
    *[(fid, "faction", "faction", label, f"Was a member of {phrase}, in any version of the group.")
      for fid, (label, phrase) in FACTIONS.items()],
    # Japan and Mexico (Wikipedia champion and winner lists; scripts/fetch_titles.py)
    ("iwgpChamp", "title", "iwgp", "IWGP Heavyweight Champ", "Held NJPW's IWGP Heavyweight or IWGP World Heavyweight Championship."),
    ("never", "title", "never", "NEVER Openweight Champ", "Held NJPW's NEVER Openweight Championship."),
    ("iwgpJr", "title", "iwgpJr", "IWGP Junior Champ", "Held NJPW's IWGP Junior Heavyweight Championship."),
    ("tripleCrown", "title", "ajpw", "Triple Crown Champion", "Held All Japan's Triple Crown Heavyweight Championship."),
    ("ghc", "title", "noah", "GHC Heavyweight Champ", "Held NOAH's GHC Heavyweight Championship."),
    ("stardomChamp", "title", "stardom", "World of Stardom Champ", "Held Stardom's World of Stardom Championship."),
    ("cmllChamp", "title", "cmll", "CMLL Heavyweight Champ", "Held the CMLL World Heavyweight Championship."),
    ("aaaMega", "title", "aaa", "AAA Mega Champion", "Held AAA's Mega Championship."),
    ("g1", "accolade", "g1", "G1 Climax Winner", "Won NJPW's G1 Climax tournament (1991-)."),
    ("bosj", "accolade", "bosj", "Super Juniors Winner", "Won NJPW's Best of the Super Juniors tournament."),
    ("carnival", "accolade", "carnival", "Champion Carnival Winner", "Won All Japan's Champion Carnival tournament."),
    ("reyDeReyes", "accolade", "reyDeReyes", "Rey de Reyes Winner", "Won AAA's Rey de Reyes tournament."),
    ("gaijin", "accolade", "gaijin", "Gaijin", "Non-Japanese wrestler who held a Japanese title or won a Japanese tournament."),
    ("legacy", "accolade", "legacy", "Lucha Legacy", "Works a family or inherited lucha name: El Hijo de..., Jr., II, or a passed-down mask."),
]
CRITERION_IDS = {c[0] for c in CRITERIA}
# Women's world titles (scripts/fetch_titles.py): not Ring criteria, just tags for Wrestling
# Wordle's World titles column, the women's match for the six men's world titles. NXT and TNA
# belts stay out, as they do for the men.
WOMENS_WORLD = {"wWwe", "wDivas", "wRaw", "wSd", "wAew"}
# Criteria that belong to one scene. They stay out of the main daily grid until region
# cards exist (see docs/regions.md); the main grid is built from criteria with no scene.
SCENE = {"iwgpChamp": "jp", "never": "jp", "iwgpJr": "jp", "tripleCrown": "jp", "ghc": "jp", "stardomChamp": "jp",
         "g1": "jp", "bosj": "jp", "carnival": "jp", "gaijin": "jp",
         "cmllChamp": "mx", "aaaMega": "mx", "reyDeReyes": "mx", "legacy": "mx"}
JP_BELTS = {k for k, v in SCENE.items() if v == "jp" and k != "gaijin"}
MX_BELTS = {k for k, v in SCENE.items() if v == "mx" and k != "legacy"}
# Lucha legacy names: El Hijo de / del, La Hija de, Jr., or a numeral (Rey Mysterio Jr., Dr. Wagner Jr., Black Warrior II).
# Only checked on lucha wrestlers (a Mexican belt or born in Mexico), so Ted DiBiase Jr. doesn't count.
LEGACY_NAME = r"(?i:^(El |La )?Hij[oa] del? )|\bJr\.?$|\b(II|III|IV|V)$"
SCENE_JUNK = r"Wrestling|Lucha Libre|Stardom|Brothers|Vacant|unification|Consejo|Championship|,"
TOURNAMENT_LABELS = {"g1": "G1 Climax", "bosj": "Best of the Super Juniors", "carnival": "Champion Carnival",
                     "reyDeReyes": "Rey de Reyes"}
# The archive only has six US promotions, but its 2025-06+ scrape filed some Japanese and
# Mexican shows under them (dropped by TRUST_UNTIL). The report counts them by event name.
INTL_SCENES = [
    ("NJPW", "Japan", r"\bNJPW\b|New Japan"),
    ("AJPW", "Japan", r"\bAJPW\b|All Japan"),
    ("NOAH", "Japan", r"\bNOAH\b"),
    ("Stardom", "Japan", r"Stardom"),
    ("Dragon Gate", "Japan", r"Dragon Gate"),
    ("DDT", "Japan", r"\bDDT\b"),
    ("other Japan", "Japan", r"Osaka Pro|Michinoku|ZERO1|Big Japan|\bBJW\b|Tokyo Joshi|\bTJPW\b|Marigold|Sendai Girls|Ice Ribbon|Gatoh Move|Kaientai|Dradition"),
    ("CMLL", "Mexico", r"\bCMLL\b"),
    ("AAA", "Mexico", r"\bAAA\b|Triplema(n|)ia"),
    ("other Mexico", "Mexico", r"Lucha|\bIWRG\b|The Crash|Naucalpan"),
]
ABROAD_CITIES = {
    "Japan": r"Tokyo|Osaka|Nagoya|Yokohama|Sapporo|Fukuoka|Kobe|Sendai|Hiroshima|Saitama|Chiba|Kyoto|Niigata|Shizuoka",
    "Mexico": r"Mexico City|Ciudad de M|Monterrey|Guadalajara|Tijuana|Puebla|Ju[aá]rez|Le[oó]n|Acapulco|Cancun|Toluca|Naucalpan",
}


def fix_cp1252(s):
    """The raw data sometimes carries Windows-1252 punctuation as C1 control characters
    ("Money in the Bank \x9118" for "Money in the Bank ‘18"): decode them as what they meant."""
    return re.sub(r"[\x80-\x9f]", lambda m: bytes([ord(m.group())]).decode("cp1252", "ignore"), s)


def rows(name):
    with open(RAW / f"{name}.csv", newline="", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            yield {k: fix_cp1252(v) if isinstance(v, str) else v for k, v in r.items()}


def clean_name(n):
    n = n.replace("\xa0", " ")
    return re.sub(r"\s*\(c\)\s*$", "", n).strip()


def name_key(n):
    # fold accents first so "André the Giant" and "Andre the Giant" match
    folded = unicodedata.normalize("NFKD", clean_name(n)).encode("ascii", "ignore").decode()
    k = re.sub(r"[^a-z0-9]", "", folded.lower())
    return k[3:] if k.startswith("the") and len(k) > 6 else k


def strip_promo(name):
    return re.sub(r"^(WWF|WWE|WCW|ECW|AEW|TNA|NXT) ", "", name).strip()


def wm_night(name):
    """'WrestleMania 39 - Night 2' style name for a real WrestleMania card, else None."""
    n = strip_promo(name)
    if not re.match(r"^WrestleMania(\s|$)", n) or re.search(r"Axxess|Backlash|Part 1|Kickoff|Fan|\((IL|NY)\)", n):
        return None
    return re.sub(r"\s+", " ", re.sub(r"\s*\(CA\)$", "", n))


def wm_base(night):
    return re.sub(r"\s*-\s*(Night|Day)\s*\d.*$", "", night)


def main():
    report = []
    promos = {r["id"]: r["abbreviation"] for r in rows("promotions")}
    wrestlers = {r["id"]: r for r in rows("wrestlers")}
    raw_count = collections.Counter(r["wrestler_id"] for r in rows("match_participants"))

    # ---- identity: one id per person ---------------------------------------
    parent = {wid: wid for wid in wrestlers}

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(a, b):
        ra, rb = find(a), find(b)
        if ra != rb:
            keep, drop = (ra, rb) if raw_count[ra] >= raw_count[rb] else (rb, ra)
            parent[drop] = keep

    by_key = collections.defaultdict(list)
    for wid, w in wrestlers.items():
        by_key[name_key(w["ring_name"])].append(wid)
    for ids in by_key.values():  # "Bret Hart (c)", "A.J. Styles" / "AJ Styles", ...
        for other in ids[1:]:
            union(ids[0], other)

    # Gimmick changes: Wikidata lists each wrestler's other ring names, so names that point
    # to exactly one Wikidata person are the same person here too (Dean Douglas -> Shane
    # Douglas, Faarooq -> Ron Simmons, The Blue Blazer -> Owen Hart).
    wd_path = RAW.parent / "wikidata.json"
    if wd_path.exists():
        wd_by_key = collections.defaultdict(set)
        for q, rec in json.loads(wd_path.read_text(encoding="utf-8")).items():
            for n in [rec["label"], *rec["aliases"]]:
                if n and len(name_key(n)) >= 4:
                    wd_by_key[name_key(n)].add(q)
        by_person = collections.defaultdict(list)
        for k, ids in by_key.items():
            qs = wd_by_key.get(k, set())
            if len(qs) == 1:
                by_person[next(iter(qs))].append(ids[0])
        auto = []
        for q, ids in by_person.items():
            roots = {find(i) for i in ids}
            if len(roots) > 1:
                auto.append(sorted({clean_name(wrestlers[i]["ring_name"]) for i in ids}))
                CHECKS.append(("Same person", auto[-1], "One wrestler under all these names", "Wikidata lists them as one person"))
                for other in ids[1:]:
                    union(ids[0], other)
        report.append(f"- REVIEW: {len(auto)} gimmick changes merged via Wikidata aliases: "
                      + "; ".join(" = ".join(names) for names in sorted(auto)[:400]))

    alias_merges = 0
    for a in rows("wrestler_aliases"):
        owner, k = a["wrestler_id"], name_key(a["alias"])
        if k != name_key(wrestlers[owner]["ring_name"]) and len(by_key.get(k, [])) == 1 and find(by_key[k][0]) != find(owner):
            union(owner, by_key[k][0])
            alias_merges += 1
    report.append(f"- ids merged because one is listed as the other's alias: {alias_merges}")

    curated_display = {}
    with open(CUR / "merges.csv", newline="", encoding="utf-8") as f:
        for m in csv.DictReader(f):
            keep, merge = by_key.get(name_key(m["keep"])), by_key.get(name_key(m["merge"]))
            if not keep or not merge:
                report.append(f"- MERGE SKIPPED (name not found): {m['keep']} <- {m['merge']}")
                continue
            union(keep[0], merge[0])
            if m["display"]:
                curated_display[name_key(m["keep"])] = m["display"]
    cid = find
    members = collections.defaultdict(set)
    for wid in wrestlers:
        members[cid(wid)].add(wid)
    display = {}
    for root, ids in members.items():
        cur = next((curated_display[name_key(wrestlers[i]["ring_name"])] for i in ids
                    if name_key(wrestlers[i]["ring_name"]) in curated_display), None)
        display[root] = cur or clean_name(wrestlers[root]["ring_name"])
    for wid in wrestlers:
        display[wid] = display[cid(wid)]
    report.append(f"- identities: {len(wrestlers)} dataset ids -> {len(members)} people")

    aliases = collections.defaultdict(set)
    for a in rows("wrestler_aliases"):
        aliases[cid(a["wrestler_id"])].add(clean_name(a["alias"]))
    for root, ids in members.items():
        aliases[root].update(clean_name(wrestlers[i]["ring_name"]) for i in ids)

    # ---- events: trust filter + de-duplication ----------------------------
    events, dropped = {}, collections.Counter()
    for e in rows("events"):
        p = promos[e["promotion_id"]]
        if e["date"] >= TRUST_UNTIL and not re.search(SHOW_PATTERNS.get(p, r"^$"), e["name"], re.I):
            dropped[p] += 1
            continue
        e["promo"] = p
        events[e["id"]] = e
    report.append(f"- events kept {len(events)}, dropped as off-brand after {TRUST_UNTIL}: {dict(dropped)}")

    canon_event, seen = {}, {}
    for eid, e in sorted(events.items(), key=lambda kv: (not kv[1]["city"], int(kv[0]))):
        key = (e["promo"], e["date"], strip_promo(e["name"]).lower())
        canon_event[eid] = seen.setdefault(key, eid)
    report.append(f"- duplicate event listings collapsed: {len(canon_event) - len(seen)}")

    # ---- matches -----------------------------------------------------------
    order = {r["id"]: int(float(r["match_order"])) for r in rows("matches") if r["match_order"]}
    matches = {}
    era_names = collections.defaultdict(collections.Counter)  # (person, year) -> ring names used that year
    with open(RAW / "match_view.csv", newline="", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            if r["event_id"] not in events:
                continue
            m = matches.get(r["match_id"])
            if m is None:
                m = matches[r["match_id"]] = {
                    "id": r["match_id"], "event": canon_event[r["event_id"]], "date": r["event_date"],
                    "promo": r["promotion_abbr"], "type": r["match_type"] or "",
                    "stip": (r["stipulation"] or "").lower(), "title": r["title_match"] == "True",
                    "dur": float(r["duration_seconds"]) if r["duration_seconds"] else 0.0,
                    "rating": float(r["rating"]) if r["rating"] else 0.0,
                    "order": order.get(r["match_id"], 0), "parts": [],
                    "names": {},  # person -> the ring name they were billed under in this match
                }
            w = cid(r["wrestler_id"])
            m["names"].setdefault(w, clean_name(wrestlers[r["wrestler_id"]]["ring_name"]))
            era_names[(w, r["event_date"][:4])][clean_name(wrestlers[r["wrestler_id"]]["ring_name"])] += 1
            if all(p[0] != w for p in m["parts"]):
                m["parts"].append((w, r["result"], r["team_number"]))
    uniq, mseen = {}, set()
    for m in matches.values():  # duplicate events leave duplicate copies of each match
        key = (m["event"], m["type"], frozenset(p[0] for p in m["parts"]))
        if key not in mseen:
            mseen.add(key)
            uniq[m["id"]] = m
    matches = uniq
    report.append(f"- matches after de-dup: {len(matches)}")

    # ---- gender: the dataset marks most women as male. Seed with anyone it marks
    # female or who held a women's title, then let singles opponents vote.
    titles = {r["id"]: r for r in rows("titles")}
    womens_titles = {t for t, r in titles.items() if re.search(r"Women|Divas|Knockouts", r["name"]) and "Tag" not in r["name"]}
    gender = {root: "m" for root in members}
    for wid, w in wrestlers.items():
        if (w["gender"] or "").lower().startswith("f"):
            gender[cid(wid)] = "f"
    for r in rows("title_reigns"):
        if r["title_id"] in womens_titles:
            gender[cid(r["wrestler_id"])] = "f"
    singles = [(m["parts"][0][0], m["parts"][1][0]) for m in matches.values() if len(m["parts"]) == 2]
    for _ in range(4):
        votes = collections.defaultdict(collections.Counter)
        for a, b in singles:
            votes[a][gender[b]] += 1
            votes[b][gender[a]] += 1
        for w, c in votes.items():
            if c["f"] + c["m"] >= 3:
                gender[w] = "f" if c["f"] > c["m"] else "m"
    report.append(f"- gender: {collections.Counter(gender[w] for w in members if total_n_raw(w, members, raw_count) >= 15)} among regulars")

    # ---- per-wrestler tags from match history ------------------------------
    tags = collections.defaultdict(set)
    promo_n, decade_n, branded_n = collections.Counter(), collections.Counter(), collections.Counter()
    first_show, first_date = {}, {}
    wwe_since = set()  # main-roster WWE matches since NXT became WWE's developmental brand
    total_n, ppv_n = collections.Counter(), collections.Counter()
    by_event = collections.defaultdict(list)
    for m in matches.values():
        by_event[m["event"]].append(m)
        ev = events[m["event"]]
        wids = [p[0] for p in m["parts"]]
        for wid in wids:
            if m["date"] < PROMO_UNTIL.get(m["promo"], "9999"):
                promo_n[(wid, m["promo"])] += 1
                first_date[(wid, m["promo"])] = min(first_date.get((wid, m["promo"]), m["date"]), m["date"])
                if m["promo"] == "WWE" and m["date"] >= NXT_SINCE:
                    wwe_since.add(wid)
                if ev["event_type"] == "ppv" or re.search(BRANDED.get(m["promo"], r"^$"), strip_promo(ev["name"]), re.I):
                    branded_n[(wid, m["promo"])] += 1
                    first_show.setdefault((wid, m["promo"]), f"{ev['date'][:4]} {strip_promo(ev['name'])}")
            decade_n[(wid, m["date"][:3])] += 1
            total_n[wid] += 1
            if ev["event_type"] == "ppv":
                ppv_n[wid] += 1
        for t in stip_tags(f"{m['type']} {m['stip']}"):
            tags_add(tags, wids, t)
        if len(wids) == 2 and m["type"] == "singles" and m["dur"] >= 1800:
            tags_add(tags, wids, "marathon")
    for ms in by_event.values():
        ms.sort(key=lambda m: m["order"])

    one_offs = []
    for (wid, p), n in promo_n.items():
        if n >= MIN_PROMO_MATCHES and (n >= SURE_PROMO_MATCHES or branded_n[(wid, p)]) and p.lower() in CRITERION_IDS:
            tags[wid].add(p.lower())
            if n < SURE_PROMO_MATCHES and total_n_raw(wid, members, raw_count) >= MIN_POOL_MATCHES:
                one_offs.append((wid, f"{display[wid]}: {p} ({first_show[(wid, p)]})"))
                CHECKS.append(("Promotion", [display[wid]], f"Wrestled for {p}", f"Only {n} match{'es' if n > 1 else ''}, first: {first_show[(wid, p)]}"))
    for (wid, dec), n in decade_n.items():
        if n >= 3 and f"d{dec}0s" in CRITERION_IDS:
            tags[wid].add(f"d{dec}0s")

    # ---- accolades derived from cards -------------------------------------
    rumble_wins, wm_mains, aew_mains = [], [], []
    for eid, ms in by_event.items():
        ev = events[eid]
        if not ms:
            continue
        if is_rumble_ppv(ev):
            for m in ms:
                if m["type"] == "royal_rumble":
                    g = match_gender(m, gender)
                    for wid, res, _ in m["parts"]:
                        if res == "win":
                            tags[wid].add("rumble")
                            rumble_wins.append((ev["date"], display[wid], g))
        if ev["promo"] == "WWE" and wm_night(ev["name"]) and (ev["date"] == "1985-03-31" or strip_promo(ev["name"]) != "WrestleMania"):
            main = ms[-1]
            tags_add(tags, [p[0] for p in main["parts"]], "wmMain")
            wm_mains.append((ev["date"], wm_night(ev["name"]), [display[p[0]] for p in main["parts"]]))
        if ev["promo"] == "AEW" and ev["event_type"] == "ppv" and not re.search(r"Zero Hour|Buy In|Taping|Part \d", ev["name"]):
            main = ms[-1]
            tags_add(tags, [p[0] for p in main["parts"]], "aewPpvMain")
            aew_mains.append((ev["date"], ev["name"], [display[p[0]] for p in main["parts"]]))

    # ---- titles -------------------------------------------------------------
    title_group = {}
    for tid, t in titles.items():
        n = t["name"]
        if len(re.findall(r"\b(Title|Titles|Championship|Briefcase|Cup)\b", n)) >= 2:
            continue  # mashed-together names from unification matches; not trusted
        for g, names in TITLE_GROUPS.items():
            if n in names:
                title_group[tid] = g
        if "Tag" in n:
            title_group[tid] = "tag"
        elif re.search(r"Women|Divas|Knockouts", n):
            title_group[tid] = "womens"
    # Singles titles "won" in multi-winner matches are worth a look: some are real
    # (David Arquette, LayCool), some are data errors (Cody Rhodes, Backlash 2009).
    # The grid keeps them all; trivia only asks about sole-winner title changes.
    wins_on = collections.defaultdict(list)
    for m in matches.values():
        if m["title"]:
            for p in m["parts"]:
                if p[1] == "win":
                    wins_on[(m["date"], p[0])].append(m)
    reigns, rejected = [], []
    for r in rows("title_reigns"):
        r["wrestler_id"] = cid(r["wrestler_id"])
        g = title_group.get(r["title_id"])
        # the archive files WWE's 2023- World Heavyweight Championship under the name the WWE
        # Championship used in 2014-16 ("WWE World Heavyweight Championship"): split it by date
        if g == "wweChamp" and titles[r["title_id"]]["name"] == "WWE World Heavyweight Championship" and r["won_date"] >= WHC_REVIVED:
            g = "whc"
        r["group"] = g
        won = wins_on.get((r["won_date"], r["wrestler_id"]), [])
        if g and g != "tag" and won and all(has_partner(m, r["wrestler_id"]) for m in won):
            rejected.append(f"{display[r['wrestler_id']]} {titles[r['title_id']]['name']} {r['won_date']}")
        reigns.append(r)
        if g:
            tags[r["wrestler_id"]].add(g)
    report.append(f"- REVIEW: singles-title reigns won only in multi-winner matches (kept for the grid, never asked in trivia): {rejected}")

    # ---- beyond the ring: Wikidata facts ------------------------------------
    wd_names, wd_taken, wd_matched = add_wikidata_tags(members, wrestlers, display, aliases, tags, report)
    debut = add_infobox(members, wrestlers, display, aliases, wd_matched, total_n, report)
    unmatched = add_title_lists(members, wrestlers, display, aliases, wd_names, tags, report)
    add_name_lists(members, wrestlers, display, aliases, wd_names, tags, report)
    add_ppv_stipulations(members, wrestlers, display, aliases, wd_names, wd_matched, tags, report)

    # ---- curation overrides -----------------------------------------------
    # (after Wikidata, so the tags sheet always has the final say)
    key_to_root = collections.defaultdict(set)
    for wid, w in wrestlers.items():
        key_to_root[name_key(w["ring_name"])].add(cid(wid))
        key_to_root[name_key(display[wid])].add(cid(wid))
    with open(CUR / "tags.csv", newline="", encoding="utf-8") as f:
        for o in csv.DictReader(f):
            ids = key_to_root.get(name_key(o["wrestler"]), set())
            if len(ids) != 1 or o["tag"] not in CRITERION_IDS | WOMENS_WORLD:
                report.append(f"- TAG OVERRIDE SKIPPED: {dict(o)}")
                continue
            root = next(iter(ids))
            (tags[root].add if o["action"] == "add" else tags[root].discard)(o["tag"])

    # ---- pool ---------------------------------------------------------------
    pool = []
    for root in members:
        t = tags.get(root, set()) & (CRITERION_IDS | WOMENS_WORLD)
        # scene titles and tournament wins let in Japanese and Mexican stars the archive barely covers
        titled = bool(t & (set(TITLE_GROUPS) | {"tag", "womens", "aewChamp"} | set(SCENE)))
        if t & JP_BELTS and "nonJP" in tags.get(root, set()):
            t.add("gaijin")
        if "wwe" in t and "nxt" not in t and root in wwe_since:
            t.add("neverNxt")
        if {"wwe", "aew"} <= t:
            t.add("aewWwe")
            w_first, a_first = first_date.get((root, "WWE")), first_date.get((root, "AEW"))
            if w_first and a_first:
                t.add("wweToAew" if w_first < a_first else "aewToWwe")
        if (total_n[root] < MIN_POOL_MATCHES and not titled) or re.search(r", | & ", display[root]) or display[root] in JUNK_NAMES:
            continue
        aka = sorted(a for a in aliases[root] if a and name_key(a) != name_key(display[root]))
        pool.append({"id": int(root), "name": display[root], "aka": aka[:8], "g": gender.get(root, ""),
                     "tags": sorted(t), "pop": ppv_n[root] * 3 + total_n[root],
                     **({"f": sorted(FACS[root], key=FACTION_RANK.get)} if FACS.get(root) else {}),
                     **({"y": debut[root]} if root in debut else {})})
    pool += scene_people(unmatched, wd_taken, pool, report)
    for p in pool:  # scene people from Wikidata carry their Wikidata number in the id
        q = f"Q{p['id'] - 1_000_000_000}" if 1_000_000_000 <= p["id"] < 3_000_000_000 else None
        if q and "y" not in p and INFOBOX.get(q, {}).get("debut"):
            p["y"] = INFOBOX[q]["debut"]
    add_legacy(pool, report)
    add_single_names(pool, report)
    # the tags sheet again, now over everyone (scene people from Wikipedia included)
    pool_by_key = collections.defaultdict(list)
    for w in pool:
        pool_by_key[name_key(w["name"])].append(w)
    with open(CUR / "tags.csv", newline="", encoding="utf-8") as f:
        for o in csv.DictReader(f):
            hit = pool_by_key.get(name_key(o["wrestler"]), [])
            if len(hit) == 1 and o["tag"] in CRITERION_IDS | WOMENS_WORLD:
                t = set(hit[0]["tags"])
                (t.add if o["action"] == "add" else t.discard)(o["tag"])
                hit[0]["tags"] = sorted(t)
    fam = [w for w in pool if "family" in w["tags"]]
    for w in fam:
        CHECKS.append(("Wrestling Family", [w["name"]], "A parent, child or sibling was also a pro wrestler", "Wikidata family links"))
    for w in pool:
        if "gaijin" in w["tags"]:
            CHECKS.append(("Gaijin", [w["name"]], "Not Japanese, and held a Japanese title or won a Japanese tournament", "Wikidata citizenship + Wikipedia title lists"))
    report.append(f"- REVIEW: Wrestling Family ({len(fam)}): " + "; ".join(w["name"] for w in fam[:400]))
    gai = [w for w in pool if "gaijin" in w["tags"]]
    report.append(f"- REVIEW: Gaijin ({len(gai)}): " + "; ".join(w["name"] for w in gai))
    pool.sort(key=lambda w: -w["pop"])
    names = collections.Counter(w["name"] for w in pool)
    report.append(f"- pool size {len(pool)}; duplicate display names: {[n for n, c in names.items() if c > 1][:30]}")

    # one or two matches is where a same-name mix-up hides (the 1980s Cobra on a 2022 AEW Dark);
    # remove a wrong one with a tags row: "Cobra,aew,remove"
    in_pool = {w["id"] for w in pool}
    shown = sorted(text for wid, text in one_offs if int(wid) in in_pool)
    report.append(f"- REVIEW: promotion tags from only one or two matches ({len(shown)}): " + "; ".join(shown))

    write_split_candidates(members, display, matches, total_n, report)

    # states, factions and the crossover splits only exist when enough well-known names fit
    known = collections.Counter(t for w in pool if w["pop"] >= WELL_KNOWN_POP for t in w["tags"])
    optional = {c[0] for c in CRITERIA if c[1] == "faction" or c[0].startswith("state") or c[0] in ("wweToAew", "aewToWwe")}
    dropped = {i for i in optional if known[i] < MIN_WELL_KNOWN}
    if dropped & {"wweToAew", "aewToWwe"}:  # one side alone is just "AEW and WWE" again
        dropped |= {"wweToAew", "aewToWwe"}
    report.append(f"- dropped for fewer than {MIN_WELL_KNOWN} well-known names: "
                  + ", ".join(f"{i} ({known[i]})" for i in sorted(dropped) if known[i] or not i.startswith("state")))
    for w in pool:
        w["tags"] = [t for t in w["tags"] if t not in dropped]
    CHECKS[:] = [c for c in CHECKS if c[0] not in {FACTIONS[i][0] for i in dropped if i in FACTIONS}]
    counts = collections.Counter(t for w in pool for t in w["tags"])
    criteria = [{"id": c[0], "group": c[1], "family": c[2], "label": c[3], "detail": c[4], "count": counts[c[0]],
                 **({"scene": SCENE[c[0]]} if c[0] in SCENE else {})} for c in CRITERIA if c[0] not in dropped]

    OUT.mkdir(parents=True, exist_ok=True)
    # every other dataset id of a person points at their id, so picks and answers saved under
    # an id that a later merge folded in still find them (Fernando is Epico since Dec 2026)
    in_pool = {p["id"] for p in pool}
    moved = {int(i): int(root) for root, ids in members.items() if int(root) in in_pool for i in ids if i != root}
    report.append(f"- moved ids (merged into another id): {len(moved)}")
    (OUT / "ring.json").write_text(json.dumps({"criteria": criteria, "factions": WORDLE_FACTIONS, "moved": moved, "wrestlers": pool}, separators=(",", ":"),
                                              ensure_ascii=False), encoding="utf-8")

    name_at = era_namer(era_names, display, wrestlers)
    questions = build_trivia(events, by_event, matches, reigns, title_group, name_at, gender, ppv_n, report)
    questions += build_scene_trivia(report)
    questions += community_questions({q["id"] for q in questions}, report)
    (OUT / "trivia.json").write_text(json.dumps(questions, indent=1, ensure_ascii=False), encoding="utf-8")

    # ---- report -------------------------------------------------------------
    lines = ["# Import report", "", "Read this after every import; spot-check the lists against what you know.", ""]
    lines += report
    lines += intl_coverage(promos, events, pool, criteria)
    lines += ["", "## Criteria counts (pool)", ""] + [f"- {c['id']}: {c['count']}" for c in criteria]
    lines += ["", "## Royal Rumble winners", ""] + [f"- {d} {n} ({g})" for d, n, g in sorted(set(rumble_wins))]
    lines += ["", "## WrestleMania final matches", ""] + [f"- {d} {e}: {' / '.join(p)}" for d, e, p in sorted(wm_mains)]
    lines += ["", "## AEW PPV final matches", ""] + [f"- {d} {e}: {' / '.join(p)}" for d, e, p in sorted(aew_mains)]
    lines += ["", "## Top of pool", ""] + [f"- {w['name']} ({w['g']}): {', '.join(w['tags'])}" for w in pool[:40]]
    lines += ["", "## Trivia counts", ""] + [f"- {k}: {v}" for k, v in collections.Counter(q['type'] for q in questions).items()]
    sample = random.Random(7).sample(questions, min(60, len(questions)))
    lines += ["", "## Trivia sample", ""] + [f"- [{q['type']}] {q['prompt']} -> **{q['options'][q['answer']]}** (of {q['options']})"
                                              for q in sorted(sample, key=lambda q: q["type"])]
    (OUT / "REPORT.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    write_fact_check(pool)
    print(f"pool {len(pool)} wrestlers, {len(questions)} questions -> {OUT}")


WIKIDATA_FACTS = {"actor": "actor", "music": "music", "mma": "combat", "boxer": "combat", "amateur": "amateur", "family": "family",
                  "olympian": "olympian", "nfl": "profootball", "cfl": "profootball", "college": "college", "strength": "strength"}
BORN = {"CA": "bornCA", "JP": "bornJP", "MX": "bornMX", "GB": "bornUK"}


def add_title_lists(members, wrestlers, display, aliases, wd_names, tags, report):
    """Fill gaps in the archive's title histories from Wikipedia's champion lists
    (scripts/fetch_titles.py). Only adds; a name must point to exactly one of our people."""
    path = RAW.parent / "titles_wiki.json"
    if not path.exists():
        report.append("- Title lists: data/raw/titles_wiki.json missing (run scripts/fetch_titles.py)")
        return
    lists = json.loads(path.read_text(encoding="utf-8"))
    by_key = names_index(members, wrestlers, display, aliases, wd_names)
    added, unmatched, unknown = collections.Counter(), collections.defaultdict(list), collections.defaultdict(list)
    for group, names in lists.items():
        if group not in CRITERION_IDS and group not in WOMENS_WORLD:
            continue
        for n in names:
            roots = by_key.get(name_key(n), set())
            if not roots and '"' in n:  # '"Hangman" Adam Page' -> 'Adam Page'
                roots = by_key.get(name_key(re.sub(r'"[^"]*"', "", n)), set())
            if len(roots) != 1:
                unmatched[group].append(n)
                if not roots:
                    unknown[group].append(n)  # nobody in the archive by that name
                continue
            root = next(iter(roots))
            if group not in tags[root]:
                tags[root].add(group)
                added[group] += 1
    report.append(f"- Title lists (Wikipedia): champions added that the archive was missing: {dict(added)}")
    report.append(f"- Title lists: names not matched to one person (often tag teams or pre-1980 champions): "
                  + "; ".join(f"{g}: {len(v)}" for g, v in unmatched.items()))
    return unknown


INFOBOX = {}  # qid -> Wikipedia infobox facts (data/raw/infobox.json)


def add_infobox(members, wrestlers, display, aliases, wd_matched, total_n, report):
    """Debut years from Wikipedia infoboxes (scripts/fetch_infobox.py), for Wordle's era clue,
    and a review list of people the archive keeps under two ids: an infobox whose ring names
    point to two or more of our people (Místico is also Sin Cara). Merges stay manual
    (data/curation/merges.csv): ring names are shared (two men wrestled as Sin Cara)."""
    path = RAW.parent / "infobox.json"
    if not path.exists():
        report.append("- Infobox: data/raw/infobox.json missing (run scripts/fetch_infobox.py); era clue uses archive decades only")
        return {}
    INFOBOX.update(json.loads(path.read_text(encoding="utf-8")))
    debut = {root: INFOBOX[q]["debut"] for root, q in wd_matched.items() if q and INFOBOX.get(q, {}).get("debut")}
    report.append(f"- Infobox: {len(INFOBOX)} articles; debut years for {len(debut)} matched people")
    by_key = names_index(members, wrestlers, display, aliases, {})
    owner = {q: root for root, q in wd_matched.items() if q}
    groups = set()
    for q, box in INFOBOX.items():
        found = set()
        for n in box.get("names", []):
            roots = by_key.get(name_key(n), set())
            if len(roots) == 1:
                found |= roots
        if q in owner:
            found.add(owner[q])
        # another Wikidata person's id is someone else, not a gimmick of this one
        found = {r for r in found if wd_matched.get(r) in (None, q)}
        if len(found) > 1 and max(total_n[r] for r in found) >= 150:
            groups.add(tuple(sorted(found, key=lambda r: -total_n[r])))
    shown = sorted(groups, key=lambda g: -max(total_n[r] for r in g))
    report.append(f"- REVIEW: one person under several ids? ({len(shown)}; add real ones to data/curation/merges.csv): "
                  + "; ".join(" = ".join(f"{display[r]} ({total_n[r]})" for r in g) for g in shown))
    return debut


def names_index(members, wrestlers, display, aliases, wd_names):
    """name key -> people: every ring name, alias, archive real name and Wikidata name."""
    by_key = collections.defaultdict(set)
    for root, ids in members.items():
        names = {display[root], *aliases[root], *wd_names.get(root, [])}
        for i in ids:
            names.add(wrestlers[i]["ring_name"])
            if wrestlers[i].get("real_name"):
                names.add(wrestlers[i]["real_name"])
        for n in names:
            if n and len(name_key(n)) >= 3:
                by_key[name_key(n)].add(root)
    return by_key


def add_name_lists(members, wrestlers, display, aliases, wd_names, tags, report):
    """2K cover stars (data/curation/covers.csv) and faction members (data/raw/factions.json,
    scripts/fetch_factions.py). A name must point to exactly one person."""
    by_key = names_index(members, wrestlers, display, aliases, wd_names)

    def one(n):
        roots = by_key.get(name_key(n), set())
        if not roots and '"' in n:  # '"Hangman" Adam Page' -> 'Adam Page'
            roots = by_key.get(name_key(re.sub(r'"[^"]*"', "", n)), set())
        if len(roots) > 1:  # "The Undertaker" is also an alias of Brian Lee: prefer the one billed by that name
            roots = {r for r in roots if name_key(display[r]) == name_key(n)}
        return next(iter(roots)) if len(roots) == 1 else None

    missed = []
    with open(CUR / "covers.csv", newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            root = one(row["wrestler"])
            if root:
                tags[root].add("cover")
            else:
                missed.append(row["wrestler"])
    report.append(f"- 2K covers: not matched to one person: {missed}")

    path = RAW.parent / "factions.json"
    if not path.exists():
        report.append("- Factions: data/raw/factions.json missing (run scripts/fetch_factions.py)")
        return
    for fid, fac in json.loads(path.read_text(encoding="utf-8")).items():
        if fid not in FACTION_RANK:
            report.append(f"- Faction {fid}: not in WORDLE_FACTIONS, skipped")
            continue
        hits, missed = set(), []
        for article, _ in fac["members"]:
            for name in FACTION_TEAMS.get(article, [article]):
                root = one(name)  # never the shown name: "Big Titan" was Rick Bognar and someone else too
                if root:
                    hits.add(root)
                else:
                    missed.append(name)
        for root in hits:
            FACS[root].add(fid)
            if fid not in FACTIONS:  # grid factions only (ids like "legacy" also name other criteria)
                continue
            tags[root].add(fid)
            CHECKS.append((FACTIONS[fid][0], [display[root]], f"Was a member of {FACTIONS[fid][1]}", f"Wikipedia: {fac['page']}"))
        report.append(f"- Faction {fid}: {len(hits)} matched ({'; '.join(sorted(display[r] for r in hits))}); "
                      f"not matched (managers, events, people outside the archive): {missed}")


def stip_tags(kind):
    """Match-type tags from a match type or stipulation text (archive or Wikipedia)."""
    kind = kind.lower()
    out = set()
    if "hell in a cell" in kind or "hell_in_a_cell" in kind:
        out.add("hiac")
    elif "cage" in kind or "six sides of steel" in kind or "lethal lockdown" in kind:
        out.add("cage")
    if "ladder" in kind or "tlc" in kind or "tables, ladders" in kind:
        out.add("ladder")
    return out


def ppv_person_finder(qid_to_root, by_key, display, teams):
    """article (+ name shown on the card) -> our people. The Wikidata id decides when we have
    it; otherwise a name must point to exactly one person. A team with no member list on the
    card is expanded from Wikidata's members (P527), or split into its names ("Paul London and
    Brian Kendrick"). Returns [(root, by_name)]."""
    def by_name(n):
        roots = by_key.get(name_key(n), set())
        if len(roots) > 1:
            roots = {r for r in roots if name_key(display[r]) == name_key(n)}
        return next(iter(roots)) if len(roots) == 1 else None

    def find(article, shown, qid):
        if qid in qid_to_root:
            return [(qid_to_root[qid], False)]
        if qid in teams:
            return [(qid_to_root[m], False) for m in teams[qid] if m in qid_to_root]
        bare = re.sub(r"\s*\(.*?\)$", "", article)
        for n in (shown, bare, re.sub(r'"[^"]*"\s*', "", shown or "")):  # 'Seth "Freakin" Rollins'
            r = by_name(n) if n else None
            if r is not None:
                return [(r, True)]
        parts = FACTION_TEAMS.get(bare) or re.split(r"\s+(?:and|&)\s+", bare)
        if len(parts) > 1:
            return [(r, True) for r in map(by_name, parts) if r is not None]
        return []
    return find


def add_ppv_stipulations(members, wrestlers, display, aliases, wd_names, wd_matched, tags, report):
    """Ladder, cage and Hell in a Cell from Wikipedia's PPV results (scripts/fetch_ppv_results.py).
    The archive files some of these as plain matches (Armageddon 2006's tag title ladder match)."""
    path = RAW.parent / "ppv_results.json"
    if not path.exists():
        report.append("- PPV stipulations: data/raw/ppv_results.json missing (run scripts/fetch_ppv_results.py)")
        return
    data = json.loads(path.read_text(encoding="utf-8"))
    find = ppv_person_finder({q: r for r, q in wd_matched.items()}, names_index(members, wrestlers, display, aliases, wd_names), display, data.get("teams", {}))
    added, unknown, examples = collections.Counter(), collections.Counter(), collections.defaultdict(list)
    for e in data["events"]:
        for m in e["matches"]:
            kinds = stip_tags(m["stip"])
            if not kinds:
                continue
            for art in m["winners"] + m["losers"]:
                hits = find(art, m["names"].get(art, ""), data["qids"].get(art))
                if not hits:
                    unknown[art] += 1
                for root, via_name in hits:
                    for t in kinds - tags[root]:
                        tags[root].add(t)
                        added[t] += 1
                        examples[t].append(f"{display[root]} ({e['event']}, {e['date'][:4]})")
                        if via_name:
                            label = next(c[3] for c in CRITERIA if c[0] == t)
                            CHECKS.append((label, [display[root]], f"Wrestled in a {m['stip']}", f"Wikipedia: {e['page']}; matched by name"))
    report.append(f"- PPV stipulations (Wikipedia): tags added that the archive was missing: {dict(added)}")
    for t, ex in sorted(examples.items()):
        report.append(f"- REVIEW: {t} added from Wikipedia PPV results ({len(ex)}): " + "; ".join(ex[:300]))
    report.append(f"- PPV stipulations: participants not matched to one person: {len(unknown)} "
                  f"(most often seen: {[a for a, _ in unknown.most_common(15)]})")


def add_single_names(pool, report):
    """Single Name: the display name is one word once a leading "The" is dropped (Kane, The Undertaker)."""
    hits = []
    for w in pool:
        bare = re.sub(r"^The ", "", w["name"])
        if " " not in bare and re.search(r"[A-Za-z]{2}", bare) and not re.search(r"\d", bare) and w["name"] not in NOT_SINGLE:
            w["tags"] = sorted({*w["tags"], "singleName"})
            hits.append(w)
    for w in hits:
        CHECKS.append(("Single Name", [w["name"]], "Goes by one name", "Guessed from the display name"))
    hits.sort(key=lambda w: -w["pop"])
    report.append(f"- REVIEW: Single Name ({len(hits)}), best known first: " + "; ".join(w["name"] for w in hits[:300]))


def scene_people(unmatched, taken, pool, report):
    """Japanese and Mexican champions the archive has never heard of (Misawa, Mayu Iwatani).
    A list name that points to exactly one Wikidata wrestler gets that person's id, aliases
    and life facts. Otherwise the Wikipedia name alone joins (Keiji Muto isn't tagged as a
    wrestler on Wikidata), minus list junk like "Vacant" or "Saito Brothers"."""
    path = RAW.parent / "wikidata.json"
    if not path.exists():
        return []
    people = json.loads(path.read_text(encoding="utf-8"))
    wd_by_key = collections.defaultdict(set)
    for q, rec in people.items():
        for n in [rec["label"], *rec["aliases"]]:
            if n:
                wd_by_key[name_key(n)].add(q)
    # tournament lists also carry the name shown that year (Black Tiger II = Eddie Guerrero);
    # those match people but never start a new one
    years = json.loads((RAW.parent / "titles_wiki.json").read_text(encoding="utf-8")).get("years", {})
    shown_only = {sh for rows_ in years.values() for _, sh, link in rows_ if sh != link}
    found, shown, skipped = collections.defaultdict(set), {}, []
    for group, names in unmatched.items():
        if group not in SCENE:
            continue
        for n in names:
            if n in shown_only:
                continue
            qs = wd_by_key.get(name_key(n), set())
            if re.search(SCENE_JUNK, n):
                continue
            if len(qs) == 1 and next(iter(qs)) not in taken:
                q = next(iter(qs))
            elif not qs:
                q = f"name:{name_key(n)}"
            else:
                skipped.append(n)
                continue
            found[q].add(group)
            shown.setdefault(q, n)
    # the merges tab also covers these people: "The Great Muta <- Keiji Muto" folds the
    # Wikipedia name's belts into the archive's person
    by_name = {name_key(w["name"]): w for w in pool}
    folds = {}
    with open(CUR / "merges.csv", newline="", encoding="utf-8") as f:
        for m in csv.DictReader(f):
            if name_key(m["keep"]) in by_name:
                folds[name_key(m["merge"])] = by_name[name_key(m["keep"])]
    out = []
    for q, groups in sorted(found.items()):
        name = shown[q]
        if name_key(name) in folds:
            keep = folds[name_key(name)]
            keep["tags"] = sorted(set(keep["tags"]) | groups)
            continue
        if name_key(name) in by_name:
            skipped.append(name)  # a different person with the same name is already in the pool
            continue
        rec = people.get(q, {"label": name, "aliases": [], "facts": []})
        aka = sorted({a for a in [rec["label"], *rec["aliases"]] if a and name_key(a) != name_key(name)})
        # stable ids: Wikidata's number, or a hash of the name, far above the archive's ids
        pid = 1_000_000_000 + int(q[1:]) if q.startswith("Q") else 3_000_000_000 + zlib.crc32(q.encode()) % 1_000_000_000
        t = groups | wd_life_tags(rec)[0]
        if real_name(name, rec):
            t.add("realName")
        if groups & JP_BELTS and "nonJP" in t:
            t.add("gaijin")
        out.append({"id": pid, "name": name, "aka": aka[:8],
                    "g": "f" if "stardomChamp" in groups else "", "tags": sorted(t & CRITERION_IDS), "pop": 0})
    report.append(f"- scene people added from Wikipedia + Wikidata (not in the archive): {len(out)}, "
                  f"{sum(w['id'] >= 3_000_000_000 for w in out)} of them unknown to Wikidata: "
                  f"{sorted(w['name'] for w in out if w['id'] >= 3_000_000_000)}; "
                  f"skipped (no single Wikidata match, or name taken): {sorted(set(skipped))}")
    return out


def write_fact_check(pool):
    """One row per guess, for volunteers: the names players actually type come first, and
    anything outside the game's pool is left off. Fill in verdict (ok / wrong) and a note."""
    by_key = {}
    for w in pool:
        for n in [w["name"], *w["aka"]]:
            by_key.setdefault(name_key(n), w)
    rows = []
    for check, names, claim, evidence in CHECKS:
        w = next((by_key[name_key(n)] for n in names if name_key(n) in by_key), None)
        if w:
            shown = " = ".join(names) if len(names) > 1 else w["name"]
            rows.append((-w["pop"], check, shown, claim, evidence))
    rows.sort()
    with open(OUT / "fact_check.csv", "w", newline="", encoding="utf-8") as f:
        out = csv.writer(f, lineterminator="\n")
        out.writerow(["#", "check", "wrestler", "claim", "evidence", "verdict", "note"])
        for i, (_, check, shown, claim, evidence) in enumerate(rows, 1):
            out.writerow([i, check, shown, claim, evidence, "", ""])


def add_legacy(pool, report):
    """Lucha Legacy: a lucha wrestler (Mexican belt or born in Mexico) whose name or an
    alias is a family or inherited name. Inherited masks the pattern misses (La Parka)
    come from tags.csv rows."""
    hits = []
    for w in pool:
        if not (set(w["tags"]) & MX_BELTS or "bornMX" in w["tags"]):
            continue
        if any(re.search(LEGACY_NAME, n.strip()) for n in [w["name"], *w["aka"]]):
            w["tags"] = sorted({*w["tags"], "legacy"})
            hits.append(w["name"])
            CHECKS.append(("Lucha Legacy", [w["name"]], "Works a family or inherited lucha name", "Guessed from the name"))
    report.append(f"- REVIEW: Lucha Legacy by name ({len(hits)}): " + "; ".join(sorted(hits)))


def wd_life_tags(rec):
    """Life-outside-the-ring tags for one Wikidata person, and whether birth came from citizenship.
    Also "nonJP" (not a criterion): no Japanese citizenship, for the Gaijin category."""
    new = {WIKIDATA_FACTS[f] for f in rec["facts"] if f in WIKIDATA_FACTS}
    citizen, birth = rec.get("citizen", []), rec.get("born_in")
    if (citizen and "JP" not in citizen) or (not citizen and birth and birth != "JP"):
        new.add("nonJP")
    # nationality: born in the country or a citizen of it
    new |= {BORN[c] for c in {birth, *citizen} if c in BORN}
    born, from_citizenship = rec.get("born_in"), False
    if not born and len(rec.get("citizen", [])) == 1:
        born, from_citizenship = rec["citizen"][0], True  # no birthplace on Wikidata: a single citizenship stands in
    if born and born != "US":
        new.add("bornAbroad")
    if rec.get("state") in US_STATES:
        new.add(f"state{US_STATES[rec['state']]}")
    return new, from_citizenship


def real_name(name, rec):
    """The real full name's first and last name, if that's the ring name: "Bryan Danielson"
    (Bryan Lloyd Danielson) and "Randy Orton" (Randal Keith Orton) count, "Jon Moxley"
    (Jonathan David Good) doesn't. Full names are Wikidata's birth name (P1477) and aliases of
    three or more words. Its given and family name fields aren't used: editors put ring names
    there (Kofi Kingston's family name reads "Kingston")."""
    words = name.split()
    if len(words) < 2:
        return None
    first, last = name_key(words[0]), name_key(" ".join(words[1:]))
    fulls = rec.get("real", []) + [a for a in rec.get("aliases", []) if '"' not in a and len(a.split()) >= 3]
    for full in fulls:
        parts = [p for p in full.replace(",", " ").split() if p.strip(".") not in ("Jr", "Sr", "II", "III", "IV")]
        if len(parts) < 2 or (full not in rec.get("real", []) and name_key(" ".join(parts)) == name_key(name)):
            continue  # too short, or an alias that is just the ring name ("Andre the Giant")
        p_first, p_last = name_key(parts[0]), name_key(parts[-1])
        # an alias can be a long ring name ("Bubba Ray Dudley"), so only the birth name may match whole
        if (full in rec.get("real", []) and name_key(name) == name_key(full)) or (last == p_last and (first == p_first or first in NICKNAMES.get(p_first, ()))):
            return f"full name {full}"
    return None


def add_wikidata_tags(members, wrestlers, display, aliases, tags, report):
    """Match Wikidata wrestlers to our people by name and add life-outside-the-ring tags.
    A match needs a name that points to exactly one person on each side; anything
    ambiguous is skipped (a wrong match would put false facts on the grid)."""
    path = RAW.parent / "wikidata.json"
    if not path.exists():
        report.append("- Wikidata: data/raw/wikidata.json missing (run scripts/fetch_wikidata.py); no beyond-the-ring tags")
        return {}, set(), {}
    people = json.loads(path.read_text(encoding="utf-8"))
    wd_by_key = collections.defaultdict(set)
    for q, rec in people.items():
        for n in [rec["label"], *rec["aliases"]]:
            if n:
                wd_by_key[name_key(n)].add(q)
    ours_by_key = collections.defaultdict(set)
    for root, ids in members.items():
        names = {display[root], *aliases[root]}
        for i in ids:
            names.add(wrestlers[i]["ring_name"])
            if wrestlers[i].get("real_name"):
                names.add(wrestlers[i]["real_name"])
        for n in names:
            if n and len(name_key(n)) >= 4:
                ours_by_key[name_key(n)].add(root)

    matched, conflicts = {}, 0
    # pins from data/curation/wikidata.csv win over name matching
    pinned_roots = set()
    with open(CUR / "wikidata.csv", newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            roots = ours_by_key.get(name_key(row["wrestler"]), set())
            if len(roots) == 1 and row["qid"] in people:
                matched[next(iter(roots))] = row["qid"]
                pinned_roots |= roots
            else:
                report.append(f"- WIKIDATA PIN SKIPPED: {dict(row)}")
    for k, roots in ours_by_key.items():
        qs = wd_by_key.get(k, set())
        if len(roots) != 1 or len(qs) != 1:
            continue
        root, q = next(iter(roots)), next(iter(qs))
        if root in pinned_roots:
            continue
        if matched.get(root, q) != q:
            conflicts += 1  # two names point to different Wikidata people: trust neither
            matched[root] = None
        elif root not in matched:
            matched[root] = q
    added = collections.Counter()
    for root, q in matched.items():
        if not q:
            continue
        new, from_citizenship = wd_life_tags(people[q])
        added["(born from citizenship)"] += from_citizenship
        for code, tag in BORN.items():
            if tag in new and people[q].get("born_in") != code:
                label = next(c[3] for c in CRITERIA if c[0] == tag)
                CHECKS.append(("Nationality", [display[root]], f"{label}, by citizenship",
                               f"Wikidata citizenship {', '.join(people[q]['citizen'])}; born in {people[q].get('born_in') or 'unknown'}"))
        why = real_name(display[root], people[q])
        if why:
            new.add("realName")
            CHECKS.append(("Uses Real Name", [display[root]], "Wrestles under their real name", f"Wikidata {why}"))
        for t in new:
            tags[root].add(t)
            added[t] += 1
    # a review sheet: well-known people and their new tags, to scan for anything Wikidata got wrong
    LIFE = set(WIKIDATA_FACTS.values()) | set(BORN.values()) | {"bornAbroad"}
    review = sorted(((display[r], q, sorted(tags[r] & LIFE)) for r, q in matched.items() if q and tags[r] & LIFE),
                    key=lambda x: x[0])
    with open(OUT / "wikidata_review.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["wrestler", "wikidata", "tags"])
        for name, q, t in review:
            w.writerow([name, f"https://www.wikidata.org/wiki/{q}", " ".join(t)])
    report.append(f"- Wikidata: {sum(1 for q in matched.values() if q)} people matched, {conflicts} skipped as ambiguous; tags added: {dict(added)}")
    # real names and aliases from Wikidata, so title lists that use "Dwayne Johnson" still find The Rock
    names = {root: [people[q]["label"], *people[q]["aliases"]] for root, q in matched.items() if q}
    return names, {q for q in matched.values() if q}, {root: q for root, q in matched.items() if q}


def intl_coverage(promos, kept_events, pool, criteria):
    """Report lines: how much Japanese and Mexican wrestling the data has."""
    by_event = collections.Counter()
    with open(RAW / "matches.csv", newline="", encoding="utf-8") as f:
        for m in csv.DictReader(f):
            by_event[m["event_id"]] += 1
    scenes = collections.defaultdict(lambda: {"events": 0, "kept": 0, "matches": 0, "years": set(), "filed": collections.Counter()})
    for e in rows("events"):
        hit = next(((s, c) for s, c, pat in INTL_SCENES if re.search(pat, e["name"])), None)
        if not hit:
            country = next((c for c, pat in ABROAD_CITIES.items() if re.search(pat, e["city"] or "")), None)
            hit = (f"{promos[e['promotion_id']]} shows held there", country) if country else None
        if not hit:
            continue
        s = scenes[hit]
        s["events"] += 1
        s["kept"] += e["id"] in kept_events
        s["matches"] += by_event[e["id"]]
        s["years"].add(e["date"][:4])
        s["filed"][promos[e["promotion_id"]]] += 1
    lines = ["", "## International coverage", "",
             "The archive has six US promotions and no country column. These are events whose name (or city) "
             "places them in Japan or Mexico; most are 2025-26 shows the scrape filed under a US promotion, "
             "which the import drops (`kept` = events the import uses). The CMLL, NJPW and AAA cards look like "
             "real rosters (Mistico, Yota Tsuji, Psycho Clown); the Stardom ones are mostly AEW names. "
             "Match counts include the scrape's many repeats of each show.", "",
             "| scene | country | events | kept | matches | years | filed under |", "|---|---|---|---|---|---|---|"]
    for (scene, country), s in sorted(scenes.items(), key=lambda kv: (kv[0][1], -kv[1]["events"])):
        yrs = f"{min(s['years'])}-{max(s['years'])}" if s["years"] else ""
        filed = ", ".join(f"{p} {n}" for p, n in s["filed"].most_common())
        lines.append(f"| {scene} | {country} | {s['events']} | {s['kept']} | {s['matches']} | {yrs} | {filed} |")
    born = collections.Counter(t for w in pool for t in w["tags"] if t in ("bornJP", "bornMX"))
    famous = [w for w in pool if w["pop"] >= 150]
    lines += ["", f"Pool: {len(pool)} wrestlers, {len(famous)} well known (pop 150+, the grid's answer pool).",
              f"Born in Japan: {born['bornJP']} ({sum('bornJP' in w['tags'] for w in famous)} well known); "
              f"born in Mexico: {born['bornMX']} ({sum('bornMX' in w['tags'] for w in famous)} well known).", "",
              "| scene criterion | in pool | well known |", "|---|---|---|"]
    for c in criteria:
        if c.get("scene"):
            lines.append(f"| {c['id']} ({c['scene']}) | {c['count']} | {sum(c['id'] in w['tags'] for w in famous)} |")
    for scene in sorted(set(SCENE.values())):
        ids = {k for k, v in SCENE.items() if v == scene}
        anyone = [w for w in pool if ids & set(w["tags"])]
        lines.append(f"| any {scene} criterion | {len(anyone)} | {sum(w['pop'] >= 150 for w in anyone)} |")
    return lines


REGIONS = {"world": "", "us": "us", "jp": "jp", "mx": "mx"}
APPROVED = {"yes", "y", "x", "true", "1"}


def community_questions(taken, report):
    """Approved rows of the questions tab. Each row's options are shuffled from its own
    prompt, so adding or approving rows never reshuffles the others."""
    path = CUR / "questions.csv"
    if not path.exists():
        return []
    qs, problems, waiting = [], [], 0
    with open(path, newline="", encoding="utf-8") as f:
        for i, row in enumerate(csv.DictReader(f), start=2):
            row = {k: (v or "").strip() for k, v in row.items() if k}
            if row.get("approved", "").lower() not in APPROVED:
                waiting += 1
                continue
            opts = [row.get(k, "") for k in ("answer", "wrong1", "wrong2", "wrong3")]
            region = row.get("region", "").lower() or "world"
            qid = "community:" + re.sub(r"[^a-z0-9]+", "-", row.get("prompt", "").lower()).strip("-")[:60]
            why = ("missing prompt or an option" if not row.get("prompt") or not all(opts)
                   else "options repeat" if len({o.lower() for o in opts}) < 4
                   else "source must be a link" if not re.match(r"https?://", row.get("source", ""))
                   else f"region must be one of {sorted(REGIONS)}" if region not in REGIONS
                   else "same prompt as another question" if qid in taken else "")
            if why:
                problems.append(f"row {i}: {why}")
                continue
            taken.add(qid)
            shuffled_opts = opts[:]
            random.Random(row["prompt"]).shuffle(shuffled_opts)
            q = {"id": qid, "type": "community", "prompt": row["prompt"], "options": shuffled_opts,
                 "answer": shuffled_opts.index(opts[0]), "source": row["source"]}
            if REGIONS[region]:
                q["scene"] = REGIONS[region]
            qs.append(q)
    report.append(f"- community questions: {len(qs)} approved, {waiting} waiting for approval"
                  + (f"; NOT USED: {'; '.join(problems)}" if problems else ""))
    return qs


def build_scene_trivia(report):
    """Tournament winners by year (Wikipedia; scripts/fetch_titles.py). Kept apart from
    build_trivia so the main bank's shuffles don't change. Each question has a scene."""
    path = RAW.parent / "titles_wiki.json"
    years = json.loads(path.read_text(encoding="utf-8")).get("years", {}) if path.exists() else {}
    rng = random.Random(1991)
    qs = []
    for group, rows_ in years.items():
        label = TOURNAMENT_LABELS.get(group)
        if not label:
            continue
        by_year = collections.defaultdict(set)
        for y, shown, link in rows_:
            by_year[y].add((shown, link))
        for y, names in sorted(by_year.items()):
            if len(names) != 1:
                continue  # two winners in one year (split blocks, tag finals): skip
            answer, person = next(iter(names))
            # nearest other winners, one name per person (Kushida and Yujiro Kushida are one)
            near = {}
            for yy, ns in sorted(by_year.items(), key=lambda kv: abs(kv[0] - y)):
                for shown, link in sorted(ns):
                    if yy != y and abs(yy - y) <= 10 and link != person and shown != answer:
                        near.setdefault(link, shown)
            pick = list(near.values())[:6]
            rng.shuffle(pick)
            opts = [answer] + pick[:3]
            if len(opts) < 4 or re.search(r", | & ", answer):
                continue
            rng.shuffle(opts)
            qs.append({"id": f"tourney:{group}:{y}", "type": "tourney", "scene": SCENE[group],
                       "prompt": f"Who won the {y} {label}?", "options": opts, "answer": opts.index(answer)})
    report.append(f"- scene trivia (tournament winners): {len(qs)}")
    return qs


def write_split_candidates(members, display, matches, total_n, report):
    """Likely renames the merges tab doesn't cover yet: one name contains the
    other (Charlotte / Charlotte Flair) and the two careers barely overlap."""
    years = collections.defaultdict(set)
    for m in matches.values():
        for p in m["parts"]:
            years[p[0]].add(int(m["date"][:4]))
    people = [r for r in members if total_n[r] >= 15 and not re.search(r", | & ", display[r])]
    def words(n):
        return [w for w in re.sub(r"[^a-z0-9 ]", "", clean_name(n).lower()).split() if w != "the"]

    keys = {r: words(display[r]) for r in people}
    out = []
    for a in people:
        ka = keys[a]
        if not ka or len("".join(ka)) < 4:
            continue
        for b in people:
            kb = keys[b]
            n = len(ka)
            # whole words at the start or end: "Charlotte" / "Charlotte Flair", "Neville" / "Adrian Neville"
            if a == b or ka == kb or len(kb) <= n or (kb[:n] != ka and kb[-n:] != ka):
                continue
            ya, yb = years[a], years[b]
            if len(ya & yb) > 1:
                continue  # active at the same time: probably two people (Jey / Jimmy Uso)
            keep, merge = (a, b) if total_n[a] >= total_n[b] else (b, a)
            out.append((total_n[a] + total_n[b], display[keep], display[merge],
                        f"{min(years[merge])}-{max(years[merge])} vs {min(years[keep])}-{max(years[keep])}"))
    out.sort(reverse=True)
    path = OUT / "merge_candidates.csv"
    OUT.mkdir(parents=True, exist_ok=True)
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["keep", "merge", "display", "note"])
        for _, keep, merge, note in out:
            w.writerow([keep, merge, keep, f"CANDIDATE: careers {note}"])
    report.append(f"- possible name splits to review: {len(out)} (data/generated/merge_candidates.csv)")


def total_n_raw(root, members, raw_count):
    return sum(raw_count[i] for i in members[root])


def tags_add(tags, wids, tag):
    for w in wids:
        tags[w].add(tag)


def is_rumble_ppv(ev):
    return ev["promo"] == "WWE" and "Royal Rumble" in ev["name"] and "Greatest" not in ev["name"]


def has_partner(m, wid):
    """True when wid didn't win alone (team numbers are often blank, so count winners)."""
    return sum(1 for p in m["parts"] if p[1] == "win") > 1


def match_gender(m, gender):
    c = collections.Counter(gender.get(p[0], "") for p in m["parts"])
    return "f" if c["f"] > c["m"] else "m"


def event_label(ev):
    """Short, plain event name: 'WWE TLC: Tables, Ladders and Chairs '09' -> 'TLC 2009'."""
    name = re.sub(r"\s+", " ", ev["name"])
    name = re.sub(r"^(WWF|WWE) ", "", name)
    name = re.sub(r"\s*-\s*(Night|Day|Part).*$|\s*(Day \d )?Taping.*$", "", name)
    name = re.sub(r"\s*\(.*?\)", "", name)
    name = name.split(":")[0].split(" - ")[0].strip()
    name = re.sub(r"['\u2018\u2019](\d\d)", lambda m: ("19" if int(m.group(1)) > 50 else "20") + m.group(1), name)
    if "WrestleMania" not in name and not re.search(r"(19|20)\d\d", name):
        name = f"{name} {ev['date'][:4]}"
    return name


TRIVIA_TITLE_LABELS = {"wweChamp": "WWE Championship", "wcwChamp": "WCW World Heavyweight Championship",
                       "ic": "Intercontinental Championship", "us": "United States Championship",
                       "ecwChamp": "ECW World Heavyweight Championship", "universal": "Universal Championship",
                       "whc": "World Heavyweight Championship"}


def era_namer(era_names, display, wrestlers):
    """name_at(person, year): the ring name they used that year (Sasha Banks in 2021, Dean Ambrose
    in 2016), falling back to their display name. Display names that merely restyle the same name
    ("Steve Austin" shown as "Stone Cold Steve Austin") are kept."""
    def name_at(root, year):
        best = None
        for dy in (0, -1, 1, -2, 2):
            c = era_names.get((root, str(int(year) + dy)))
            if c:
                best = c.most_common(1)[0][0]
                break
        shown = display[root]
        if not best:
            return shown
        k, k_shown, k_root = name_key(best), name_key(shown), name_key(wrestlers[root]["ring_name"])
        if k == k_shown or (k == k_root and k in k_shown):
            return shown
        return best
    return name_at


def build_trivia(events, by_event, matches, reigns, title_group, name_at, gender, ppv_n, report):
    rng = random.Random(1985)
    qs = []
    skipped = collections.Counter()

    seen_ids = set()

    def add(qtype, prompt, answer, distractors, key):
        qid = f"{qtype}:{key}"
        if qid in seen_ids or re.search(r", | & ", answer):
            skipped[qtype] += 1
            return
        distractors = [d for d in distractors if not re.search(r", | & ", d or "") and d not in JUNK_NAMES]
        opts = [answer]
        for d in distractors:
            if d and d not in opts:
                opts.append(d)
        if len(opts) < 4:
            skipped[qtype] += 1
            return
        opts = opts[:4]
        rng.shuffle(opts)
        seen_ids.add(qid)
        qs.append({"id": qid, "type": qtype, "prompt": prompt, "options": opts,
                   "answer": opts.index(answer)})

    def name_in(m, w, year):
        """The name w was billed under in match m (Dean Douglas in 1995, Bryan Danielson in AEW),
        unless it only restyles the name they'd otherwise be shown with (Steve Austin)."""
        shown, billed = name_at(w, year), m["names"].get(w)
        if not billed:
            return shown
        kb, ks = name_key(billed), name_key(shown)
        return shown if kb == ks or kb in ks or ks in kb else billed

    def famous(ids, k, exclude, year, g=None):
        cand = sorted({w for w in ids if name_at(w, year) not in exclude and name_at(w, year) not in JUNK_NAMES
                       and (not g or gender.get(w) == g)}, key=lambda w: (-ppv_n[w], int(w)))
        top = cand[:max(k * 3, 8)]
        rng.shuffle(top)
        return [name_at(w, year) for w in top[:k]]

    # Royal Rumble winners; distractors are the biggest names in that same Rumble
    for eid, ms in by_event.items():
        ev = events[eid]
        if not is_rumble_ppv(ev):
            continue
        for m in ms:
            winners = sorted({p[0] for p in m["parts"] if p[1] == "win"})
            if m["type"] != "royal_rumble" or len(winners) != 1:
                continue
            w, g, year = winners[0], match_gender(m, gender), ev["date"][:4]
            label = ("women's " if g == "f" else "men's ") if int(year) >= 2018 else ""
            add("rumble", f"Who won the {year} {label}Royal Rumble?", name_at(w, year),
                famous([p[0] for p in m["parts"]], 3, {name_at(w, year)}, year, g), f"{year}{g}")

    # WrestleMania: final-match winner, host city
    wm_cities = {}
    year_ids = collections.defaultdict(set)
    for m in matches.values():
        if events[m["event"]]["event_type"] == "ppv":
            year_ids[m["date"][:4]].update(p[0] for p in m["parts"])
    for eid, ms in by_event.items():
        ev = events[eid]
        night = wm_night(ev["name"]) if ev["promo"] == "WWE" else None
        if not night or not ms or (ev["date"] != "1985-03-31" and night == "WrestleMania") or "Taping" in night:
            continue
        if ev["city"]:
            wm_cities[wm_base(night)] = (ev["date"], ev["city"])
        main = ms[-1]
        if len(main["parts"]) == 2 and {p[1] for p in main["parts"]} == {"win", "loss"}:
            win = next(p[0] for p in main["parts"] if p[1] == "win")
            lose = next(p[0] for p in main["parts"] if p[1] == "loss")
            y = ev["date"][:4]
            # someone from the match before it wrestled again: an impromptu match after the main event
            # (Yokozuna beat Bret Hart at WrestleMania IX, then lost to Hogan), so ask about the final match
            encore = len(ms) > 1 and bool({p[0] for p in main["parts"]} & {p[0] for p in ms[-2]["parts"]})
            what = "the final match" if encore else "the main event"
            winner, loser = name_in(main, win, y), name_in(main, lose, y)
            add("wmMain", f"Who won {what} of {night.replace(' - ', ' ')}?",
                winner, [loser] + famous(year_ids[y], 2, {winner, loser, name_at(win, y), name_at(lose, y)},
                                         y, gender.get(win)), night)
    cities = sorted({c for _, c in wm_cities.values()})
    for base, (date, city) in wm_cities.items():
        add("wmCity", f"Which city hosted {base}?", city,
            rng.sample([c for c in cities if c != city], 3), base)

    # Title changes, confirmed by the title match itself
    title_matches = collections.defaultdict(list)
    for m in matches.values():
        if m["title"]:
            title_matches[m["date"]].append(m)
    by_title = collections.defaultdict(list)
    for r in reigns:
        by_title[(r["title_id"], r["group"])].append(r)  # one belt's lineage (see WHC_REVIVED)
    for (tid, g), rs in by_title.items():
        if g not in TRIVIA_TITLE_LABELS:
            continue
        rs.sort(key=lambda r: r["won_date"])
        for prev, cur in zip(rs, rs[1:]):
            champ, before = cur["wrestler_id"], prev["wrestler_id"]
            if champ == before or cur["won_date"] < "1984":
                continue
            m = next((m for m in title_matches.get(cur["won_date"], [])
                      if (champ, "win") in {(p[0], p[1]) for p in m["parts"]}
                      and (before, "loss") in {(p[0], p[1]) for p in m["parts"]}
                      and not has_partner(m, champ)), None)
            if not m:
                skipped["lineage-unconfirmed"] += 1
                continue
            ev = events[m["event"]]
            if ev["event_type"] != "ppv" and "MSG" not in ev["name"]:
                skipped["lineage-tv"] += 1
                continue
            yr = int(cur["won_date"][:4])
            y = cur["won_date"][:4]
            in_match = {p[0] for p in m["parts"]}
            label, key = TRIVIA_TITLE_LABELS[g], f"{tid}:{cur['won_date']}"
            if m["type"] in ("royal_rumble", "battle_royal"):
                # won in a Rumble or a battle royal (often for a vacant title): nobody was "beaten" for it,
                # so ask who won it, with others from the same match as the wrong options
                champ_name = name_in(m, champ, y)
                where = f"the {y} Royal Rumble match" if m["type"] == "royal_rumble" else f"the battle royal at {event_label(ev)}"
                add("lineage", f"Who won the {label} in {where}?", champ_name,
                    famous(list(in_match), 3, {champ_name, name_at(champ, y)}, y, gender.get(champ)), key)
                continue
            # anyone else in the match (a triple threat, a ladder match) stays out of the wrong options
            near = [r["wrestler_id"] for r in rs if abs(int(r["won_date"][:4]) - yr) <= 6 and r["wrestler_id"] not in in_match]
            winner, loser = name_in(m, champ, y), name_in(m, before, y)
            add("lineage", f"Who did {winner} beat for the {label} at {event_label(ev)}?",
                loser, famous(near, 3, {winner, loser, name_at(champ, y), name_at(before, y)}, y, gender.get(before)), key)

    # Classics: the highest-rated PPV singles matches
    rated = [m for m in matches.values() if m["rating"] and len(m["parts"]) == 2 and m["type"] == "singles"
             and events[m["event"]]["event_type"] == "ppv" and {p[1] for p in m["parts"]} == {"win", "loss"}]
    rated.sort(key=lambda m: -m["rating"])
    peers_by_year = collections.defaultdict(set)
    for m in rated[:3000]:
        peers_by_year[m["date"][:4]].update(p[0] for p in m["parts"])
    for m in rated[:600]:
        ev = events[m["event"]]
        win = next(p[0] for p in m["parts"] if p[1] == "win")
        lose = next(p[0] for p in m["parts"] if p[1] == "loss")
        if min(ppv_n[win], ppv_n[lose]) < 25:
            skipped["classic-obscure"] += 1
            continue
        y = m["date"][:4]
        winner, loser = name_in(m, win, y), name_in(m, lose, y)
        add("classic", f"Who did {winner} defeat at {event_label(ev)}?", loser,
            famous([w for w in peers_by_year[y] if w not in (win, lose)], 3, {winner, loser, name_at(win, y), name_at(lose, y)},
                   y, gender.get(lose)), m["id"])

    # Which promotion ran this pay-per-view? Not WWE among the wrong options when WWE (NXT included)
    # also ran a show by that name: the Great American Bash 2004-09, NXT Halloween Havoc, Wrestlepalooza 2025.
    show_base = lambda name: re.sub(r"\s*\b(19|20)\d\d\b|\s*'\d\d", "", re.sub(r"\s*\(.*\)$", "", strip_promo(name))).strip()
    wwe_shows = {re.sub(r"^NXT\s+", "", show_base(ev["name"])).lower() for ev in events.values() if ev["promo"] == "WWE"}
    wwe_shows |= {"the great american bash", "starrcade", "halloween havoc", "wrestlepalooza"}  # some past the archive's end
    seen_names = set()
    for eid, ev in events.items():
        if ev["event_type"] != "ppv" or ev["promo"] not in ("WCW", "ECW", "TNA", "AEW") or eid not in by_event:
            continue
        base = re.sub(r"\s*\(.*\)$", "", strip_promo(ev["name"]))
        base = re.sub(r"\s*\b(19|20)\d\d\b|\s*'\d\d", "", base).strip()
        if base.lower() in seen_names or re.search(r"WCW|ECW|TNA|AEW|Impact|Nitro|Dynamite|Part \d|Taping|Zero Hour|Weekly|#\d", base, re.I):
            continue
        seen_names.add(base.lower())
        others = [p for p in ("WWE", "WCW", "ECW", "TNA", "AEW") if p != ev["promo"] and not (p == "WWE" and base.lower() in wwe_shows)]
        add("promotion", f"Which promotion ran {base}?", ev["promo"], rng.sample(others, 3), base)

    report.append(f"- trivia questions generated: {len(qs)}; skipped: {dict(skipped)}")
    return qs


if __name__ == "__main__":
    if "--no-cagematch" in sys.argv:
        import import_open
        import_open.main()
    else:
        main()
