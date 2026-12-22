import { useIsFocused } from "expo-router";
import { useEffect, useReducer, useState } from "react";
import { ActivityIndicator, BackHandler } from "react-native";

import { useLang } from "@ptracker/shared/i18n";
import {
  NARRATOR_COLOR,
  gameReducer,
  initialGameState,
  playerColor,
  validateSetup,
  type WolfSetup,
} from "@ptracker/shared/wolf-game";
import { DealTurn } from "@/components/games/deal-turn";
import { GamesPinSetup, useEnterGameModeOnce } from "@/components/games/game-mode-entry";
import { GameScreen } from "@/components/games/game-screen";
import { PassPhone } from "@/components/games/pass-phone";
import { WolfCard } from "@/components/games/wolf/wolf-card";
import { WolfChoose } from "@/components/games/wolf/wolf-choose";
import { WolfDay } from "@/components/games/wolf/wolf-day";
import { WolfEnd } from "@/components/games/wolf/wolf-end";
import { WolfNarrator } from "@/components/games/wolf/wolf-narrator";
import { WolfRemoval } from "@/components/games/wolf/wolf-removal";
import { WolfRoster } from "@/components/games/wolf/wolf-roster";
import { WolfRulesButton } from "@/components/games/wolf/wolf-rules-button";
import { WolfSetupWizard } from "@/components/games/wolf/wolf-setup";
import { WolfThisGame } from "@/components/games/wolf/wolf-this-game";
import { useGameOnScreen } from "@/lib/use-game-on-screen";
import { getStoredWolfSetup, setStoredWolfSetup } from "@/lib/wolf-game-storage";
import { useConfirmLeave } from "@/lib/leave-game";

export default function WolfScreen() {
  const { t } = useLang();
  const [state, dispatch] = useReducer(gameReducer, undefined, () => initialGameState());
  const [draft, setDraft] = useState<WolfSetup | null>(null);
  const [step, setStep] = useState(0);
  // A game was played on this device before: the wizard may offer to skip its steps.
  const [played, setPlayed] = useState(false);
  // The This game screen opened from a Rules button covers the game until it is closed.
  const [rulesOpen, setRulesOpen] = useState(false);
  const pinReady = useEnterGameModeOnce();
  const onScreen = useGameOnScreen();
  const dayTimer = state.phase === "day" && state.setup.timerMinutes > 0;

  // The day timer stands still while the game is off screen, whatever covers the day (the rules too).
  useEffect(() => {
    if (dayTimer) dispatch({ type: onScreen ? "resume" : "pause", at: Date.now() });
  }, [dayTimer, onScreen]);

  useEffect(() => {
    getStoredWolfSetup().then((saved) => {
      setDraft(saved);
      setPlayed(validateSetup(saved).length === 0);
    });
  }, []);

  // Back asks first once cards are dealt, and from then on there is no back or exit in the
  // header. Before the deal, back on This game goes back to the setup, as its own back does.
  const inProgress = state.phase !== "setup" && state.phase !== "rules" && state.phase !== "end";
  const preDeal = state.phase === "rules";

  // Back closes the rules over the game, as their own Close does; before the deal, both backs
  // go to the setup, as This game's own back does.
  const focused = useIsFocused();
  const backToSetup = () => {
    setDraft(state.setup);
    dispatch({ type: "newGame", at: Date.now() });
  };
  const backOver = () => {
    if (rulesOpen) setRulesOpen(false);
    else backToSetup();
  };
  useConfirmLeave(inProgress && !rulesOpen, rulesOpen || preDeal, backOver);
  useEffect(() => {
    if ((!rulesOpen && !preDeal) || !focused) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      backOver();
      return true;
    });
    return () => sub.remove();
    // backOver reads only rulesOpen and state.setup, which are in the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rulesOpen, preDeal, focused, state.setup]);

  if (!pinReady) return <GamesPinSetup title={t.wolfTitle} />;

  const { phase, setup, night } = state;
  const names = setup.players;
  const reveal = () => dispatch({ type: "reveal", at: Date.now() });
  const next = () => dispatch({ type: "next", rng: Math.random, at: Date.now() });
  const pick = (target: number | null) => dispatch({ type: "choose", target, at: Date.now() });
  const heal = () => dispatch({ type: "heal", at: Date.now() });
  const openRules = () => setRulesOpen(true);
  const newGame = backToSetup;

  let body: React.ReactNode = null;
  // A screen that belongs to one player takes that player's colour.
  let color: string | undefined;
  // A held card must not sit in a ScrollView: the press is lost as soon as the finger drifts.
  let held = false;

  if (phase === "setup") {
    body = draft ? (
      <WolfSetupWizard
        value={draft}
        onChange={setDraft}
        step={step}
        onStep={setStep}
        quickStart={played}
        onStart={() => {
          void setStoredWolfSetup(draft);
          setPlayed(true);
          setStep(0);
          dispatch({ type: "start", setup: draft, at: Date.now() });
        }}
      />
    ) : (
      <ActivityIndicator />
    );
  } else if (phase === "rules") {
    body = (
      <WolfThisGame
        setup={setup}
        onDeal={() => dispatch({ type: "deal", rng: Math.random, at: Date.now() })}
        onBack={newGame}
      />
    );
  } else if (rulesOpen) {
    body = <WolfThisGame setup={setup} onClose={() => setRulesOpen(false)} />;
  } else if (phase === "deal" && state.turn === names.length) {
    color = NARRATOR_COLOR;
    body = (
      <>
        <WolfRulesButton onPress={openRules} ink />
        <PassPhone name={t.wolfTheNarrator} revealed={state.revealed} revealLabel={t.wolfShowAllRoles} onReveal={reveal}>
          <WolfRoster state={state} onStart={next} />
        </PassPhone>
      </>
    );
  } else if (phase === "deal") {
    color = playerColor(state.turn);
    held = true;
    body = (
      <>
        <WolfRulesButton onPress={openRules} ink />
        <DealTurn key={`deal-${state.turn}`} name={names[state.turn]} revealed={state.revealed} onReveal={reveal} onNext={next}>
          <WolfCard state={state} />
        </DealTurn>
      </>
    );
  } else if (phase === "night" && night && setup.night === "narrator") {
    body = <WolfNarrator state={state} onPick={pick} onHeal={heal} onNext={next} onRules={openRules} />;
  } else if (phase === "night" && night) {
    const seat = night.order[night.visit];
    color = playerColor(seat);
    // The task card and the result card are both held; between them sits the open choice.
    if (night.stage !== "choose") {
      held = true;
      body = (
        <>
          <WolfRulesButton onPress={openRules} ink />
          <DealTurn
            key={`night-${night.number}-${night.lap}-${seat}-${night.stage}`}
            name={names[seat]}
            title={night.stage === "result" ? names[seat] : undefined}
            revealed={state.revealed}
            onReveal={reveal}
            onNext={next}
            nextLabel={t.wolfContinue}>
            <WolfCard state={state} />
          </DealTurn>
        </>
      );
    } else {
      body = <WolfChoose state={state} onPick={pick} />;
    }
  } else if (phase === "morning" || (phase === "day" && state.dayStep === "result")) {
    body = (
      <WolfRemoval
        state={state}
        onShoot={(target) => dispatch({ type: "shoot", target, at: Date.now() })}
        onContinue={() => dispatch({ type: "continue", at: Date.now() })}
        onRules={phase === "morning" ? openRules : undefined}
      />
    );
  } else if (phase === "day") {
    body = (
      <WolfDay
        state={state}
        onVote={() => dispatch({ type: "vote", at: Date.now() })}
        onTalk={() => dispatch({ type: "talk", at: Date.now() })}
        onVoteOut={(target) => dispatch({ type: "voteOut", target, at: Date.now() })}
        onRules={openRules}
      />
    );
  } else {
    body = <WolfEnd state={state} onPlayAgain={() => dispatch({ type: "playAgain", at: Date.now() })} onNewGame={newGame} />;
  }

  return (
    <GameScreen
      title={t.wolfTitle}
      tone="game"
      color={color}
      scroll={!held}
      nav={!inProgress}
      confirmBack={inProgress}
      onBack={preDeal ? backToSetup : undefined}>
      {body}
    </GameScreen>
  );
}
