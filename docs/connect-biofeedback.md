# Biofeedback in CXD: from sensor to state to trait

**Status:** design proposal, 26 December 2026. Nothing here is built except breath read from a VR controller in the Unity starter, and that has not been tested on a headset.

**Problem:** creators can usually get a number out of a sensor. What they struggle with is deciding what the number should do, so that the feedback feels meaningful to the participant and helps a state become a trait. CXD should help with that decision first, and with the wiring second.

**For:** people building CXD Connect, and creators designing with the Biological Reality plane.

---

## 1. The idea: map a skill, not a sensor

"Heart rate changes the colour" is a connection, not a design. The participant sees something change and learns nothing from it. A mapping becomes meaningful when it answers five questions, in this order:

1. **Which state is this for?** Taken from State Mapping.
2. **What can the participant do to get there?** Something they can feel and influence: lengthen the exhale, soften the shoulders, become still.
3. **Which signal shows that they are doing it?** Only now choose a sensor.
4. **What does the world do in response?** One clear answer, in one main sense.
5. **What do they take home?** Taken from Trait Mapping: the same skill, without the device.

CXD can turn the answers into one sentence that anyone on the team can check:

> When **your exhale gets longer**, **the flock comes closer**, so you learn that **slow breathing settles you**. By the end the flock no longer answers, and **you can still do it**.

If a creator cannot finish the sentence, the mapping is not ready, whatever the sensor.

## 2. Give each signal one job

| Job | What it means | Suits |
|---|---|---|
| **Control** | The participant steers with it, moment to moment | Breath, muscle tension, movement, stillness |
| **Mirror** | It shows them something they cannot normally perceive | Heartbeat, slow changes in heart rhythm |
| **Adapt** | The experience quietly adjusts its pace or intensity | Skin conductance, movement, heart rate |
| **Measure** | Nothing responds. It is recorded, with consent, to learn whether the design works | Any |

Many weak mappings use a slow signal for control. The participant tries something, nothing happens, and they stop trusting the world.

## 3. Signal guide

| Signal | Good for | Speed | Watch out for |
|---|---|---|---|
| **Breath** | Control. The best first choice: people can feel it and change it at will | Immediate | Chasing the feedback can lead to overbreathing. Reward ease and long exhales, never big or fast breaths |
| **Heartbeat** | Mirror: a pulse in the hand, or light on each beat | One beat | Can worry some people. Offer an off switch, and never speed it up artificially |
| **Heart rhythm (HRV)** | Mirror or adapt, together with slow breathing | Needs a window of many beats, so tens of seconds or more | Not a stress score. Movement and missed beats spoil it |
| **Skin conductance (EDA)** | Adapt: ease off when arousal climbs | Seconds behind the event | Shows arousal, but not whether it is joy or fear. Never label the emotion |
| **Muscle tension (EMG)** | Control: letting go of the jaw or shoulders | Fast | Placement matters |
| **Brain activity (EEG)** | Experimental only | Varies | Blinks, jaw and headset movement can look like a signal. Do not claim it reads meditation or consciousness |
| **Movement and stillness** | Control or adapt, from the headset and controllers, with no extra sensor | Immediate | Stillness must never be required from someone who cannot be still |

Three facts from the literature shape this table:

- Heart rate swings are largest when breathing at about six breaths a minute, where heart rate and breathing move in phase. The best rate differs between people, so six is a starting point, not a target ([Lehrer and Gevirtz, 2014](https://doi.org/10.3389/fpsyg.2014.00756)).
- Skin conductance responses take a few seconds to begin and to peak, and their shape varies within and between people ([Benedek and Kaernbach, 2010](https://pmc.ncbi.nlm.nih.gov/articles/PMC2892750)).
- A scoping review of VR biofeedback in health found that heart rate or HRV was the most used signal, in half of the studies, and reported higher motivation and involvement ([review, 2022](https://link.springer.com/article/10.1007/s00508-021-01991-z)). Better engagement is not proof of a lasting change.

The advice in the other columns is design guidance to be tested with creators, not established fact.

## 4. Choosing the response

- **One signal, one main response.** Add a second sense only to reinforce the first.
- **Make it feel like the same thing.** Inhale expands, exhale releases. Tension tightens, softening opens. The participant should not need a legend.
- **Match the speeds.** Breath can move light directly. Heart rhythm should drift something slow, such as weather, warmth or harmony.
- **Compare people with themselves.** Take a short baseline at the start. Never compare with an average person.
- **Reward without failing.** Nothing should go dark, die or scold when the signal goes the wrong way. The world waits.
- **Do not amplify distress.** If arousal climbs, the response gets calmer, not more intense.
- **Say when the signal is lost,** or fall back gently to something paced. Never pretend that a fallback is the participant.

| Sense | Works well with | Example |
|---|---|---|
| Visual | Breath, slow heart rhythm | Distance, density, warmth, openness of the space |
| Sound | Breath, heart rhythm | Filter, number of voices, harmony |
| Haptic | Breath, heartbeat | A swell in the hand, one soft pulse per beat |
| Space and pace | Stillness, arousal | How close things come, how long a stage lasts |

## 5. From state to trait: the feedback has to leave

If calm only happens while the lights respond, the participant has learned to use the lights. CXD should ask creators to plan the fade, using the flow stages they already have:

| Phase | Flow stage | Feedback |
|---|---|---|
| **Discover** | Induction | Clear and immediate. They notice that the world is listening |
| **Practise** | Journey | Strong, and tied to one skill |
| **Merge** | Peak | Softer. Attention moves from the display to the body |
| **Let go** | Integration | Off. They do it alone, and the world stays kind |
| **Carry** | After | One cue and one small practice for daily life |

One session can create a state. A trait needs repetition over days or weeks, so a project that names a trait should also say what happens after the headset comes off. This fading schedule is a hypothesis: our search did not find a study that tests it directly, so CXD should present it as a design pattern and never promise a trait.

## 6. How CXD helps the creator

**The Signal Map.** A guided card on the canvas that asks the five questions, starting from the State and Trait Mapping already in the project. It produces the sentence in section 1 and one row in a table:

| Signal | Job | For state | Participant does | Response | Speed | Fades in | If lost | Take-home |
|---|---|---|---|---|---|---|---|---|
| Breath | Control | Slow breathing, absorbed attention | Lengthens the exhale | The flock gathers and releases | Immediate | Integration | Paced breath, shown as a guide | Three belly breaths, hand on belly |

**The assistant suggests, the creator chooses.** From the project's states and traits it proposes up to three mappings, each with its reason, its cheapest sensor and its main risk. "No sensor needed" is a valid suggestion.

**Checks.** CXD warns about:
- a slow signal used for control;
- one signal driving many things at once;
- no baseline, or no plan for a lost signal;
- a trait with no fade and no take-home practice;
- a response that grows with distress;
- medical or emotion-reading claims.

**Two quick tests, before any engine work:**
1. **Does it teach?** Without being told, can someone say what the world responds to within a minute?
2. **Is it really theirs?** Let them try their own live signal and a recording of someone else's, and tell them afterwards. If they cannot tell which was theirs, the mapping is decoration. That may be fine, but call it that.

## 7. How it reaches the engine

```
sensor ─► adapter ─► clean and check ─► personal baseline ─► value 0 to 1 + confidence
                                                                   │
        visuals, sound, haptics, pace  ◄─  response curve, strength per stage
```

- **XSpec** gains a `signals` list with the fields of the Signal Map. The canvas table already reaches the agent today as plain rows, so a creator can start with it before the structured version exists.
- **The kit** has one signal interface, giving a value and a confidence. The visuals never know which device is behind it. A lost signal lowers the confidence, and the response blends to the fallback.
- **A simulator comes first.** Every signal can be driven by a slider or a recording, so creators design the feeling before buying hardware.
- **The building agent** installs only the adapter that the project needs, shows the raw and cleaned signal on a debug panel, and reports which device it tested.

| Route | Gives | Notes |
|---|---|---|
| Controllers and headset | Breath at the belly, stillness | No extra hardware. The first to build |
| Bluetooth heart rate straps | Heart rate, and beat intervals on straps that send them | A [standard Bluetooth service](https://www.bluetooth.com/specifications/specs/heart-rate-service/), so one adapter can cover many brands. Needs a native Unity plugin on Quest |
| [LSL4Unity](https://github.com/labstreaminglayer/LSL4Unity) | Research devices, EEG, EDA, streamed from a computer | Installs from git. Support on Quest itself must be confirmed on a device |
| OSC | Anything that a computer can forward | Good for installations |

WebXR has a limit: developers [report](https://communityforums.atmeta.com/discussions/dev-quest/support-of-web-bluetooth-ble-in-quest-browser/1242380) that Quest Browser does not connect to Bluetooth sensors, so web builds should plan to receive signals from a companion computer. Recheck this before building.

## 8. Privacy and safety

- Body data stays on the device by default. CXD stores the mapping, never the recording.
- Recording needs a separate, clear yes, and can be declined without losing the experience.
- An experience must be complete without a sensor.
- This is not medical. No diagnosis, no treatment claims. Breath holds, fast breathing and strong intensity need a warning and a person responsible for the session.

## 9. Order of work

| When | What |
|---|---|
| **January** | Breath from the controller working on a headset, with the simulator and the paced fallback. The Signal Map as a canvas template with a short guide. The mapping advice included in every engine guide |
| **After release** | `signals` in XSpec, checks, and assistant suggestions |
| **Then** | Bluetooth heart rate adapter for Unity, then a route for research devices |
| **Later** | More signals, other engines, and learning from playtests which mappings people understand |

**Done when:** a creator with no biofeedback experience goes from a state and a trait to a mapping that passes both tests in section 6, using only CXD and the simulator.
