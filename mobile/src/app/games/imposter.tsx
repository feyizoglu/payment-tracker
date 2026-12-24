import { useEffect, useReducer, useState } from "react";
import { ActivityIndicator, Text } from "react-native";

import { useLang } from "@ptracker/shared/i18n";
import {
  CATEGORY_LABEL_KEYS,
  GAME_THEME,
  gameReducer,
  initialGameState,
  playerColor,
  type ImposterSetup,
} from "@ptracker/shared/imposter";
import { DealTurn } from "@/components/games/deal-turn";
import { GamesPinSetup, useEnterGameModeOnce } from "@/components/games/game-mode-entry";
import { GameScreen } from "@/components/games/game-screen";
import { ImposterDiscuss } from "@/components/games/imposter-discuss";
import { ImposterResult } from "@/components/games/imposter-result";
import { ImposterSetupForm } from "@/components/games/imposter-setup";
import { PassPhone } from "@/components/games/pass-phone";
import { WolfPicker } from "@/components/games/wolf/wolf-picker";
import { getStoredSetup, setStoredSetup } from "@/lib/imposter-storage";
import { useConfirmLeave } from "@/lib/leave-game";

export default function ImposterScreen() {
  const { t, lang } = useLang();
  const [state, dispatch] = useReducer(gameReducer, undefined, () => initialGameState());
  const [draft, setDraft] = useState<ImposterSetup | null>(null);
  const pinReady = useEnterGameModeOnce();

  useEffect(() => {
    getStoredSetup().then(setDraft);
  }, []);

  // A round is played from the deal to the vote: no back or exit in the header, and back asks first.
  const inProgress = state.phase !== "setup" && state.phase !== "result";
  useConfirmLeave(inProgress);

  if (!pinReady) return <GamesPinSetup title={t.imposterTitle} />;

  const { phase, setup, round, turn, revealed } = state;
  const names = setup.players;
  // Deal and vote belong to one player at a time: the screen takes that player's colour.
  const ownTurn = round !== null && (phase === "deal" || phase === "vote");

  let body: React.ReactNode = null;

  if (phase === "setup") {
    body = draft ? (
      <ImposterSetupForm
        value={draft}
        onChange={setDraft}
        onStart={() => {
          void setStoredSetup(draft);
          dispatch({ type: "start", setup: draft, lang, rng: Math.random, at: Date.now() });
        }}
      />
    ) : (
      <ActivityIndicator />
    );
  } else if (round && phase === "deal") {
    const card = round.cards[turn];
    // The card text is the same colour for every role: only the words differ.
    const label = (
      <Text className="text-base" style={{ color: GAME_THEME.muted }}>
        {t.imposterYourWord}
      </Text>
    );
    body = (
      <DealTurn
        key={turn}
        name={names[turn]}
        progress={`${turn + 1} / ${names.length}`}
        nextLabel={turn === names.length - 1 ? t.imposterGoDiscuss : undefined}
        revealed={revealed}
        onReveal={() => dispatch({ type: "reveal", at: Date.now() })}
        onNext={() => dispatch({ type: "next", at: Date.now() })}>
        {card.kind === "word" ? (
          <>
            {label}
            <Text className="text-center text-[34px] font-bold leading-[42px]" style={{ color: GAME_THEME.text }}>
              {card.text}
            </Text>
          </>
        ) : (
          <>
            <Text className="text-center text-[34px] font-bold leading-[42px]" style={{ color: GAME_THEME.text }}>
              {t.imposterYouAre}
            </Text>
            {card.word ? (
              <>
                {label}
                <Text className="text-center text-[34px] font-bold leading-[42px]" style={{ color: GAME_THEME.text }}>
                  {card.word}
                </Text>
              </>
            ) : (
              <Text className="font-normal" style={{ color: GAME_THEME.muted }}>
                {t.imposterCategoryHint.replace("{category}", t[CATEGORY_LABEL_KEYS[card.category]])}
              </Text>
            )}
          </>
        )}
      </DealTurn>
    );
  } else if (round && phase === "discuss") {
    body = (
      <ImposterDiscuss
        starter={names[round.starter]}
        starterColor={playerColor(round.starter)}
        timerMinutes={setup.timerMinutes}
        voting={setup.voting}
        onFinish={() => dispatch({ type: "finishDiscussion", at: Date.now() })}
      />
    );
  } else if (round && phase === "vote") {
    body = (
      <PassPhone name={names[turn]} revealed={revealed} revealLabel={t.imposterOpenBallot} onReveal={() => dispatch({ type: "reveal", at: Date.now() })}>
        <Text className="pt-2 text-center text-[26px] font-bold leading-8" style={{ color: GAME_THEME.ink }}>
          {t.imposterWhoIs}
        </Text>
        <WolfPicker
          options={names.flatMap((_, seat) => (seat === turn ? [] : [{ seat, enabled: true }]))}
          names={names}
          selected={null}
          onPick={(target) => dispatch({ type: "vote", target, at: Date.now() })}
          fill
        />
      </PassPhone>
    );
  } else if (phase === "result") {
    body = (
      <ImposterResult
        state={state}
        onNextRound={() => dispatch({ type: "nextRound", lang, rng: Math.random, at: Date.now() })}
        onEnd={() => {
          setDraft(state.setup);
          dispatch({ type: "end", at: Date.now() });
        }}
      />
    );
  }

  return (
    <GameScreen
      title={t.imposterTitle}
      tone="game"
      color={ownTurn ? playerColor(turn) : undefined}
      scroll={phase !== "deal"}
      nav={!inProgress}
      confirmBack={inProgress}>
      {body}
    </GameScreen>
  );
}
