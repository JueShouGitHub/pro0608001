/**
 * ZPass Through - 足球传球策略游戏
 * 单文件 React Native + TypeScript 实现
 * 依赖: react-native-svg (expo: expo install react-native-svg)
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  Modal,
  Animated,
  StatusBar,
  Platform,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, {
  Rect,
  Circle,
  Line,
  Text as SvgText,
  Defs,
  RadialGradient,
  Stop,
  G,
  Path,
} from 'react-native-svg';

// ─── Types ───────────────────────────────────────────────────────────────────

interface Player {
  id: number;
  x: number;
  y: number;
}

interface Defender {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface AnimBall {
  x: number;
  y: number;
}

type GamePhase = 'idle' | 'playing' | 'animating' | 'gameover';

interface GameState {
  phase: GamePhase;
  score: number;
  level: number;
  passCount: number;
  maxPasses: number;
  ballHolder: number;
  players: Player[];
  defenders: Defender[];
  combo: number;
  timerVal: number;
  animBall: AnimBall | null;
  shootTarget: { from: Player; to: { x: number; y: number } } | null;
}

// ─── Constants ───────────────────────────────────────────────────────────────

const { width: SW, height: SH } = Dimensions.get('window');
const FIELD_W = Math.min(SW - 32, 380);
const FIELD_H = FIELD_W * 1.35;
const FW = 340; // internal SVG coordinate width
const FH = 460; // internal SVG coordinate height
const PLAYER_R = 16;
const DEFENDER_R = 16;
const INTERCEPT_R = 26;
const TIMER_DURATION = 20000; // 20s per round

// ─── Helpers ─────────────────────────────────────────────────────────────────

function rnd(a: number, b: number): number {
  return a + Math.random() * (b - a);
}

function isBlocked(
  from: { x: number; y: number },
  to: { x: number; y: number },
  defenders: Defender[]
): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len < 1) return false;
  for (const d of defenders) {
    const t = ((d.x - from.x) * dx + (d.y - from.y) * dy) / (len * len);
    const tc = Math.max(0, Math.min(1, t));
    const px = from.x + tc * dx - d.x;
    const py = from.y + tc * dy - d.y;
    if (Math.sqrt(px * px + py * py) < INTERCEPT_R) return true;
  }
  return false;
}

function genLevel(lvl: number): Pick<GameState, 'players' | 'defenders' | 'maxPasses'> {
  const nDef = Math.min(2 + lvl, 7);
  const nAtt = Math.min(3 + Math.floor(lvl / 2), 7);
  const maxPasses = Math.max(2, 5 - Math.floor(lvl / 3));

  const attPositions = [
    { x: FW / 2, y: 420 },
    { x: 80, y: 360 },
    { x: 260, y: 350 },
    { x: 160, y: 300 },
    { x: 60, y: 240 },
    { x: 280, y: 230 },
    { x: 160, y: 175 },
  ];

  const players: Player[] = attPositions.slice(0, nAtt).map((p, i) => ({ id: i, ...p }));

  const defenders: Defender[] = Array.from({ length: nDef }, (_, i) => ({
    id: i,
    x: rnd(40, FW - 40),
    y: rnd(80, FH - 120),
    vx: (Math.random() - 0.5) * 1.6 * (1 + lvl * 0.12),
    vy: (Math.random() - 0.5) * 1.2 * (1 + lvl * 0.1),
  }));

  return { players, defenders, maxPasses };
}

// ─── Field Drawing Component ──────────────────────────────────────────────────

interface FieldProps {
  players: Player[];
  defenders: Defender[];
  ballHolder: number;
  animBall: AnimBall | null;
  shootTarget: GameState['shootTarget'];
  onPlayerPress: (idx: number) => void;
  phase: GamePhase;
}

const Field: React.FC<FieldProps> = ({
  players,
  defenders,
  ballHolder,
  animBall,
  shootTarget,
  onPlayerPress,
  phase,
}) => {
  const stripeCount = 6;

  return (
    <Svg
      width={FIELD_W}
      height={FIELD_H}
      viewBox={`0 0 ${FW} ${FH}`}
    >
      <Defs>
        <RadialGradient id="fieldGrad" cx="50%" cy="40%" r="60%">
          <Stop offset="0%" stopColor="#35904a" />
          <Stop offset="100%" stopColor="#276338" />
        </RadialGradient>
        <RadialGradient id="defAura" cx="50%" cy="50%" r="50%">
          <Stop offset="0%" stopColor="#ef4444" stopOpacity="0.25" />
          <Stop offset="100%" stopColor="#ef4444" stopOpacity="0" />
        </RadialGradient>
        <RadialGradient id="ballGlow" cx="50%" cy="50%" r="50%">
          <Stop offset="0%" stopColor="#fbbf24" stopOpacity="0.35" />
          <Stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
        </RadialGradient>
      </Defs>

      {/* Background */}
      <Rect x={0} y={0} width={FW} height={FH} fill="url(#fieldGrad)" rx={10} />

      {/* Pitch stripes */}
      {Array.from({ length: stripeCount }, (_, i) => (
        <Rect
          key={i}
          x={0}
          y={(i * FH) / stripeCount}
          width={FW}
          height={FH / stripeCount}
          fill={i % 2 === 0 ? 'rgba(0,0,0,0.04)' : 'transparent'}
        />
      ))}

      {/* Field lines */}
      <Rect x={12} y={12} width={FW - 24} height={FH - 24} fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth={1.5} rx={3} />
      <Line x1={12} y1={FH / 2} x2={FW - 12} y2={FH / 2} stroke="rgba(255,255,255,0.25)" strokeWidth={1.5} />
      <Circle cx={FW / 2} cy={FH / 2} r={40} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth={1.2} />
      {/* Top goal area */}
      <Rect x={FW / 2 - 50} y={12} width={100} height={50} fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth={1.2} />
      <Rect x={FW / 2 - 82} y={12} width={164} height={86} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth={1} />
      {/* Bottom goal area */}
      <Rect x={FW / 2 - 50} y={FH - 62} width={100} height={50} fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth={1.2} />
      <Rect x={FW / 2 - 82} y={FH - 98} width={164} height={86} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth={1} />
      {/* Center dot */}
      <Circle cx={FW / 2} cy={FH / 2} r={3} fill="rgba(255,255,255,0.4)" />
      <Circle cx={FW / 2} cy={FH - 80} r={3} fill="rgba(255,255,255,0.3)" />

      {/* Pass lines - show when playing */}
      {(phase === 'playing') && players.map((p, i) => {
        if (i === ballHolder) return null;
        const bh = players[ballHolder];
        const blocked = isBlocked(bh, p, defenders);
        return (
          <Line
            key={`line-${i}`}
            x1={bh.x} y1={bh.y}
            x2={p.x} y2={p.y}
            stroke={blocked ? 'rgba(239,68,68,0.55)' : 'rgba(110,231,183,0.55)'}
            strokeWidth={1.8}
            strokeDasharray="5,4"
          />
        );
      })}

      {/* Shoot target line */}
      {shootTarget && (
        <Line
          x1={shootTarget.from.x} y1={shootTarget.from.y}
          x2={shootTarget.to.x} y2={shootTarget.to.y}
          stroke="rgba(251,191,36,0.75)"
          strokeWidth={2}
          strokeDasharray="6,3"
        />
      )}

      {/* Defenders */}
      {defenders.map(d => (
        <G key={`def-${d.id}`}>
          <Circle cx={d.x} cy={d.y} r={INTERCEPT_R} fill="url(#defAura)" />
          <Circle cx={d.x} cy={d.y} r={DEFENDER_R} fill="#c0392b" stroke="rgba(255,255,255,0.3)" strokeWidth={1.5} />
          <SvgText x={d.x} y={d.y + 4} fontSize={8} textAnchor="middle" fill="rgba(255,255,255,0.9)" fontWeight="bold">
            DEF
          </SvgText>
        </G>
      ))}

      {/* Players */}
      {players.map((p, i) => {
        const isBall = i === ballHolder;
        return (
          <G key={`pl-${p.id}`} onPress={() => onPlayerPress(i)}>
            {isBall && <Circle cx={p.x} cy={p.y} r={26} fill="url(#ballGlow)" />}
            <Circle
              cx={p.x} cy={p.y} r={PLAYER_R}
              fill={isBall ? '#e67e22' : '#2980b9'}
              stroke={isBall ? 'rgba(251,191,36,0.8)' : 'rgba(255,255,255,0.4)'}
              strokeWidth={isBall ? 2.5 : 1.5}
            />
            {isBall && (
              <>
                <Circle cx={p.x + 11} cy={p.y - 11} r={6} fill="#fff" stroke="#888" strokeWidth={1} />
                <Path
                  d={`M${p.x + 7},${p.y - 11} Q${p.x + 11},${p.y - 15} ${p.x + 15},${p.y - 11}`}
                  fill="none" stroke="#bbb" strokeWidth={0.8}
                />
              </>
            )}
            <SvgText x={p.x} y={p.y + 4} fontSize={9} textAnchor="middle" fill="#fff" fontWeight="bold">
              {i === 0 ? 'GK' : String(i + 1)}
            </SvgText>
            {/* Invisible hit area for easier tapping */}
            <Circle cx={p.x} cy={p.y} r={24} fill="transparent" />
          </G>
        );
      })}

      {/* Animated ball */}
      {animBall && (
        <G>
          <Circle cx={animBall.x} cy={animBall.y} r={7} fill="#fff" stroke="#888" strokeWidth={1} />
          <Path
            d={`M${animBall.x - 4},${animBall.y} Q${animBall.x},${animBall.y - 4} ${animBall.x + 4},${animBall.y}`}
            fill="none" stroke="#bbb" strokeWidth={0.8}
          />
        </G>
      )}
    </Svg>
  );
};

// ─── Main Game Component ──────────────────────────────────────────────────────

const PassThrough: React.FC = () => {
  const [gs, setGs] = useState<GameState>({
    phase: 'idle',
    score: 0,
    level: 1,
    passCount: 0,
    maxPasses: 5,
    ballHolder: 0,
    players: [],
    defenders: [],
    combo: 0,
    timerVal: 100,
    animBall: null,
    shootTarget: null,
  });

  const [msg, setMsg] = useState('Tap to start');
  const [comboText, setComboText] = useState('');
  const [showModal, setShowModal] = useState(true);
  const [modalMode, setModalMode] = useState<'start' | 'gameover'>('start');

  const comboAnim = useRef(new Animated.Value(0)).current;
  const timerAnim = useRef(new Animated.Value(1)).current;
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const defTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const gsRef = useRef(gs);
  gsRef.current = gs;

  const clearTimers = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (defTimerRef.current) clearInterval(defTimerRef.current);
    if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
  }, []);

  const showComboFlash = useCallback((text: string) => {
    setComboText(text);
    comboAnim.setValue(0);
    Animated.sequence([
      Animated.timing(comboAnim, { toValue: 1, duration: 200, useNativeDriver: true }),
      Animated.delay(500),
      Animated.timing(comboAnim, { toValue: 0, duration: 300, useNativeDriver: true }),
    ]).start();
  }, [comboAnim]);

  const startTimerBar = useCallback(() => {
    timerAnim.setValue(1);
    Animated.timing(timerAnim, {
      toValue: 0,
      duration: TIMER_DURATION,
      useNativeDriver: false,
    }).start();
  }, [timerAnim]);

  const startDefenderLoop = useCallback(() => {
    defTimerRef.current = setInterval(() => {
      setGs(prev => {
        if (prev.phase === 'gameover' || prev.phase === 'idle') return prev;
        const updatedDefs = prev.defenders.map(d => {
          let nx = d.x + d.vx;
          let ny = d.y + d.vy;
          let vx = d.vx;
          let vy = d.vy;
          if (nx < 28 || nx > FW - 28) { vx *= -1; nx = Math.max(28, Math.min(FW - 28, nx)); }
          if (ny < 60 || ny > FH - 70) { vy *= -1; ny = Math.max(60, Math.min(FH - 70, ny)); }
          return { ...d, x: nx, y: ny, vx, vy };
        });
        return { ...prev, defenders: updatedDefs };
      });
    }, 50);
  }, []);

  const startTimerLoop = useCallback(() => {
    timerRef.current = setInterval(() => {
      setGs(prev => {
        if (prev.phase !== 'playing') return prev;
        const next = prev.timerVal - 0.7;
        if (next <= 0) {
          clearTimers();
          setMsg('⏰ Time\'s up!');
          setTimeout(() => {
            setModalMode('gameover');
            setShowModal(true);
          }, 600);
          return { ...prev, timerVal: 0, phase: 'gameover' };
        }
        return { ...prev, timerVal: next };
      });
    }, 140);
  }, [clearTimers]);

  const animatePass = useCallback(
    (
      from: { x: number; y: number },
      to: { x: number; y: number },
      onDone: () => void
    ) => {
      const dur = 260;
      const start = Date.now();
      const tick = () => {
        const t = Math.min((Date.now() - start) / dur, 1);
        const x = from.x + (to.x - from.x) * t;
        const y = from.y + (to.y - from.y) * t;
        setGs(prev => ({ ...prev, animBall: { x, y } }));
        if (t < 1) {
          animFrameRef.current = requestAnimationFrame(tick);
        } else {
          setGs(prev => ({ ...prev, animBall: null }));
          onDone();
        }
      };
      animFrameRef.current = requestAnimationFrame(tick);
    },
    []
  );

  const endRound = useCallback(
    (success: boolean, currentGs: GameState) => {
      clearTimers();
      timerAnim.stopAnimation();
      if (success) {
        const nextLevel = currentGs.level + 1;
        showComboFlash(`⚽ Goal! +${50 + currentGs.level * 10}`);
        setTimeout(() => {
          const data = genLevel(nextLevel);
          setGs(prev => ({
            ...prev,
            phase: 'playing',
            level: nextLevel,
            passCount: 0,
            ballHolder: 0,
            combo: 0,
            animBall: null,
            shootTarget: null,
            ...data,
          }));
          setMsg('Continue! Find open space!');
          startTimerBar();
          startDefenderLoop();
          startTimerLoop();
          setShowModal(false);
        }, 1100);
      } else {
        setGs(prev => ({ ...prev, phase: 'gameover' }));
        setTimeout(() => {
          setModalMode('gameover');
          setShowModal(true);
        }, 700);
      }
    },
    [clearTimers, timerAnim, showComboFlash, startTimerBar, startDefenderLoop, startTimerLoop]
  );

  const doShoot = useCallback(
    (currentGs: GameState) => {
      if (currentGs.phase === 'gameover') return;
      const shooter = currentGs.players[currentGs.ballHolder];
      const gx = FW / 2 + (Math.random() - 0.5) * 60;
      const gy = 22;
      setMsg('⚽ Shoot!');
      setGs(prev => ({
        ...prev,
        phase: 'animating',
        shootTarget: { from: shooter, to: { x: gx, y: gy } },
      }));
      animatePass(shooter, { x: gx, y: gy }, () => {
        setGs(prev => ({ ...prev, shootTarget: null }));
        const chance = 0.45 + currentGs.passCount * 0.09 + Math.min(currentGs.combo * 0.05, 0.3);
        const scored = Math.random() < chance;
        if (scored) {
          const bonus = 50 + currentGs.level * 10;
          const newGs: GameState = {
            ...currentGs,
            score: currentGs.score + bonus,
            animBall: null,
            shootTarget: null,
          };
          setGs(newGs);
          endRound(true, newGs);
        } else {
          setMsg('😤 Missed! Try again!');
          endRound(false, currentGs);
        }
      });
    },
    [animatePass, endRound]
  );

  const doPass = useCallback(
    (toIdx: number, currentGs: GameState) => {
      const from = currentGs.players[currentGs.ballHolder];
      const to = currentGs.players[toIdx];
      if (isBlocked(from, to, currentGs.defenders)) {
        setMsg('⛔ Pass blocked! Find another route!');
        return;
      }
      setGs(prev => ({ ...prev, phase: 'animating' }));
      animatePass(from, to, () => {
        const newCombo = currentGs.combo + 1;
        const pts = 10 * newCombo;
        const newScore = currentGs.score + pts;
        const newPassCount = currentGs.passCount + 1;
        const newGs: GameState = {
          ...currentGs,
          phase: 'playing',
          ballHolder: toIdx,
          passCount: newPassCount,
          combo: newCombo,
          score: newScore,
          animBall: null,
        };
        setGs(newGs);
        if (newCombo > 1) showComboFlash(`Combo x${newCombo} +${pts}`);
        else setMsg('✅ Pass complete!');

        if (newPassCount >= currentGs.maxPasses || to.y < 140) {
          setTimeout(() => doShoot(newGs), 300);
        }
      });
    },
    [animatePass, showComboFlash, doShoot]
  );

  const handlePlayerPress = useCallback(
    (idx: number) => {
      const current = gsRef.current;
      if (current.phase !== 'playing') return;
      if (idx === current.ballHolder) {
        if (current.passCount >= 1) {
          doShoot(current);
        } else {
          setMsg('Pass first, then shoot!');
        }
        return;
      }
      doPass(idx, current);
    },
    [doPass, doShoot]
  );

  const startGame = useCallback(() => {
    clearTimers();
    const data = genLevel(1);
    const newGs: GameState = {
      phase: 'playing',
      score: 0,
      level: 1,
      passCount: 0,
      maxPasses: data.maxPasses,
      ballHolder: 0,
      players: data.players,
      defenders: data.defenders,
      combo: 0,
      timerVal: 100,
      animBall: null,
      shootTarget: null,
    };
    setGs(newGs);
    setMsg('Tap teammates to pass!');
    setShowModal(false);
    startTimerBar();
    startDefenderLoop();
    startTimerLoop();
  }, [clearTimers, startTimerBar, startDefenderLoop, startTimerLoop]);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  const timerColor = timerAnim.interpolate({
    inputRange: [0, 0.3, 0.6, 1],
    outputRange: ['#ef4444', '#f97316', '#eab308', '#3b9ded'],
  });

  const timerWidth = timerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  const comboScale = comboAnim.interpolate({
    inputRange: [0, 0.4, 0.7, 1],
    outputRange: [0.6, 1.15, 1, 0.8],
  });

  return (
    <View style={styles.root}>
      <Image source={require('./assets/bg.png')} style={styles.background} resizeMode="cover" />
      <SafeAreaView style={styles.safe}>
        <StatusBar barStyle="light-content" backgroundColor="#0d2137" />
        <View style={styles.container}>

        {/* Header */}
        <View style={styles.topbar}>
          <View style={styles.scoreCard}>
            <Text style={styles.scoreLabel}>Score</Text>
            <Text style={styles.scoreVal}>{gs.score}</Text>
          </View>
          <View style={[styles.scoreCard, styles.midCard]}>
            <Text style={styles.scoreLabel}>Pass</Text>
            <Text style={[styles.scoreVal, styles.passVal]}>{gs.passCount}/{gs.maxPasses}</Text>
          </View>
          <View style={styles.scoreCard}>
            <Text style={styles.scoreLabel}>Level</Text>
            <Text style={styles.scoreVal}>{gs.level}</Text>
          </View>
        </View>

        {/* Timer bar */}
        <View style={styles.timerWrap}>
          <Animated.View
            style={[styles.timerBar, { width: timerWidth, backgroundColor: timerColor }]}
          />
        </View>

        {/* Message */}
        <View style={styles.msgBar}>
          <Text style={styles.msgText}>{msg}</Text>
        </View>

        {/* Field */}
        <View style={styles.fieldWrap}>
          <Field
            players={gs.players}
            defenders={gs.defenders}
            ballHolder={gs.ballHolder}
            animBall={gs.animBall}
            shootTarget={gs.shootTarget}
            onPlayerPress={handlePlayerPress}
            phase={gs.phase}
          />

          {/* Combo flash overlay */}
          <Animated.View
            style={[
              styles.comboFlash,
              {
                opacity: comboAnim,
                transform: [{ scale: comboScale }],
              },
            ]}
            pointerEvents="none"
          >
            <Text style={styles.comboText}>{comboText}</Text>
          </Animated.View>
        </View>

        {/* Controls */}
        <View style={styles.controls}>
          <TouchableOpacity
            style={[styles.btn, styles.btnPrimary]}
            onPress={() => {
              if (gs.phase === 'idle' || gs.phase === 'gameover') {
                setModalMode('start');
                setShowModal(true);
              } else if (gs.phase === 'playing') {
                doShoot(gsRef.current);
              }
            }}
            activeOpacity={0.8}
          >
            <Text style={styles.btnPrimaryText}>
              {gs.phase === 'playing' ? '⚽ Shoot' : 'Start Game'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.btn, styles.btnSecondary]}
            onPress={() => {
              clearTimers();
              timerAnim.stopAnimation();
              setModalMode('start');
              setShowModal(true);
              setGs(prev => ({ ...prev, phase: 'idle', players: [], defenders: [] }));
            }}
            activeOpacity={0.8}
          >
            <Text style={styles.btnSecondaryText}>Reset</Text>
          </TouchableOpacity>
        </View>

        {/* Modal */}
        <Modal visible={showModal} transparent animationType="fade">
          <View style={styles.modalBg}>
            <View style={styles.modalCard}>
              <Text style={styles.modalIcon}>
                {modalMode === 'start' ? '⚽' : gs.score > 150 ? '🏆' : '😤'}
              </Text>
              <Text style={styles.modalTitle}>
                {modalMode === 'start'
                  ? 'ZPass Through'
                  : gs.score > 150 ? 'Great Job!' : 'Keep Trying!'}
              </Text>
              <Text style={styles.modalSub}>
                {modalMode === 'start'
                  ? 'Test your tactical vision'
                  : `Level ${gs.level} · ${gs.combo} passes`}
              </Text>
              {modalMode === 'gameover' && (
                <Text style={styles.modalScore}>{gs.score} points</Text>
              )}
              <TouchableOpacity
                style={styles.modalBtn}
                onPress={() => {
                  setShowModal(false);
                  startGame();
                }}
                activeOpacity={0.85}
              >
                <Text style={styles.modalBtnText}>
                  {modalMode === 'start' ? 'Start Game' : 'Play Again'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

      </View>
    </SafeAreaView>
  </View>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: {
    flex: 1,
    position: 'relative',
  },
  safe: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  container: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'android' ? 12 : 8,
    paddingBottom: 16,
  },
  background: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  topbar: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  scoreCard: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 12,
    paddingVertical: 6,
    paddingHorizontal: 18,
    alignItems: 'center',
    minWidth: 72,
  },
  midCard: {
    paddingHorizontal: 14,
  },
  scoreLabel: {
    fontSize: 10,
    color: 'rgba(255,255,255,0.5)',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  scoreVal: {
    fontSize: 22,
    fontWeight: '700',
    color: '#ffffff',
    lineHeight: 28,
  },
  passVal: {
    fontSize: 14,
    color: '#7ec8f4',
  },
  timerWrap: {
    width: '100%',
    height: 5,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: 7,
  },
  timerBar: {
    height: '100%',
    borderRadius: 3,
  },
  msgBar: {
    height: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  msgText: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.75)',
    letterSpacing: 0.3,
  },
  fieldWrap: {
    position: 'relative',
    borderRadius: 12,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 10,
  },
  comboFlash: {
    position: 'absolute',
    top: '35%',
    alignSelf: 'center',
    left: 0,
    right: 0,
    alignItems: 'center',
    pointerEvents: 'none' as any,
  },
  comboText: {
    fontSize: 22,
    fontWeight: '700',
    color: '#ffe066',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 6,
  },
  controls: {
    width: '100%',
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  btn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnPrimary: {
    backgroundColor: '#1a6bbf',
    shadowColor: '#3b9ded',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 6,
  },
  btnPrimaryText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  btnSecondary: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  btnSecondaryText: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 15,
    fontWeight: '600',
  },
  // Modal
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(13,33,55,0.92)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalCard: {
    backgroundColor: '#1a3a5c',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    borderRadius: 24,
    padding: 32,
    alignItems: 'center',
    minWidth: 240,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 20 },
    shadowOpacity: 0.5,
    shadowRadius: 40,
    elevation: 20,
  },
  modalIcon: {
    fontSize: 52,
    marginBottom: 8,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#ffffff',
    marginBottom: 6,
  },
  modalSub: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.55)',
    marginBottom: 16,
    textAlign: 'center',
  },
  modalScore: {
    fontSize: 38,
    fontWeight: '700',
    color: '#7ec8f4',
    marginBottom: 20,
  },
  modalBtn: {
    backgroundColor: '#1a6bbf',
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 40,
    width: '100%',
    alignItems: 'center',
    shadowColor: '#3b9ded',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 6,
  },
  modalBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
});

export default PassThrough;