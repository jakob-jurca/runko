# Why a runner comes back

Written 2026-12-24. The walkthrough was done in headless Chrome at 390 px against a simulated backend and clock
(the Chrome extension was not connected). No real runner has tested this yet.

## What works, and why

| Finding | Source | What we take |
|---|---|---|
| Habits took 66 days on average, from 18 to 254. One missed day did not spoil the process. | Lally et al., [UCL](https://www.ucl.ac.uk/news/2009/aug/how-long-does-it-take-form-habit) | Forgive a miss. Three months is the right horizon. |
| In a study of 61,293 gym members, 45% of the programmes raised weekly visits, by 9 to 27%. The best one gave a small bonus for returning after a missed workout. | Milkman et al. 2021, [Penn Today](https://penntoday.upenn.edu/news/wharton-study-best-ways-boost-workout-habits) | Reward the return, not only the unbroken run. |
| Gamification raises activity a little (g = 0.42) and much of it fades after the programme (g = 0.15). | Mazeas et al. 2022, [JMIR](https://www.jmir.org/2022/1/e26779) | Points alone will not carry it. Tie them to the runner's own plan and season. |
| Deciding when and where to exercise helps (0.31, later 0.24). | Bélanger-Gravel et al. 2013, [PubMed](https://pubmed.ncbi.nlm.nih.gov/23480428/) | Ask "Kdaj običajno tečeš?" on day 1 and use it for reminders. |
| Duolingo: separating the streak from the daily goal raised day-14 retention by 3.3%; a weekend pause brought more people back a week later. | [Duolingo blog](https://blog.duolingo.com/improving-the-streak), [Duolingo engineering](https://making.duolingo.com/how-streaks-keep-duolingo-learners-committed-to-their-language-goals) | The daily step must be tiny, and pausing must not cost anything. |
| Strava counts streaks in weeks. | [Strava](https://support.strava.com/hc/en-us/articles/36553427481997-Streaks-on-Strava) | Weekly, because rest days are training. |
| Runna lets people realign a plan or say they are not at 100%. | [Runna](https://support.runna.com/en/articles/13531498-how-to-use-not-feeling-100) | "Boli" and "Težke" are answers with a consequence, not failures. |
| Web push on iPhone needs a home-screen app and a tap (iOS 16.4). | [WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) | Show the steps instead of a button that cannot work. |

The company numbers are the companies' own. They come from language learning, not running.

## Where Runko lost people

- **Day 1:** nine questions, then the ordinary Today page. Nothing marked the plan as an achievement.
- **Day 2:** finishing a run earned one small tick.
- **Rest day:** the same two sentences each time. No reason to open it.
- **Day 7 and 30:** the page looked like day 2. Nothing showed what had been built up.
- **After a missed week:** "opravljenih 0 od 3" and nothing else.
- **Any day:** no reminder existed on the web.

## The system: Vzpon

One rule: **every day by the plan lifts you 20 m, running or resting.** Height passes real places, from Nova Gorica
to Triglav and beyond. Everything else hangs on it:

1. **Start** (`/zacetek`): the first 20 m, the height waiting on goal day, the first session, the usual time to run.
2. **Daily check** (ten seconds): "Kako so danes noge?" with an answer that fits and one short tip. On a rest day it counts the day.
3. **The moment after a run:** height rises and one true thing about this run is named.
4. **Weeks:** kept if at most one session is missing. Illness, injury and holidays pause them.
5. **Coming back:** what is still theirs, one question, no list of missed runs. The first run counts double.
6. **Next:** the next session, the next place in days, height on goal day.
7. **Reminders:** opt-in web push, one a day at most, asked after a run. After a week away one message, then silence.

A half-marathon plan of 19 weeks ends near Grintovec (2,558 m). Triglav takes about five months.

## What we refused

Daily streaks, points for kilometres, leagues, loot boxes, countdowns, streaks for sale, sad messages, rewards for
weight. More running than planned adds no height and is never praised.

## Heights

Slovenian Wikipedia for the Slovenian and foreign peaks; Nova Gorica 93.4 m from
[English Wikipedia](https://en.wikipedia.org/wiki/Nova_Gorica); Everest 8,848.86 m from the
[2020 announcement](https://www.npr.org/2020/12/08/944152693/everest-gets-a-growth-spurt-as-china-nepal-revise-official-elevation-upward).
Grintovec and Škrlatica come from search results only.
