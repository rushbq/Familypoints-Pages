import React, { useEffect, useMemo, useState } from 'react';
import {
  AppState,
  GoalReward,
  GoalRewardStatus,
  RewardCard,
  ScoreItem,
  ScoreType,
  StampCard,
  User,
} from '../types';
import { Icons } from './Icons';
import { Button } from './ui/Button';
import {
  formatGoalDateRange,
  getActiveRewardCards,
  getActiveStampCards,
  getTodayDateKey,
  getUnusedDiscountCards,
  isGoalPendingDecision,
  isGoalWithinActiveWindow,
  isStampCardComplete,
} from '../services/familyUtils';
import { calculateScore } from '../services/storageService';

type TeamColor = 'purple' | 'orange';
type GoalDecision = GoalRewardStatus.ACHIEVED | GoalRewardStatus.NOT_ACHIEVED;

interface ParentHomeProps {
  currentUser: User;
  data: AppState;
  children: User[];
  teamColors: TeamColor[];
  onQuickAdd: (childId: string, item: ScoreItem) => void;
  onOpenLogger: (childId: string, type: 'POSITIVE' | 'NEGATIVE') => void;
  onOpenRedeem: (childId: string) => void;
  onAdjustStamp: (card: StampCard, delta: number) => void;
  onRedeemStampCard: (card: StampCard) => void;
  onRedeemRewardCard: (card: RewardCard) => void;
  onResolveGoal: (goal: GoalReward, status: GoalDecision) => void;
}

const QUICK_ITEM_COUNT = 6;
const QUICK_LOOKBACK_DAYS = 60;
const SELECTED_CHILD_KEY = 'familypoints.parentSelectedChild';

const readSelectedChild = (): string | null => {
  try {
    return window.localStorage.getItem(SELECTED_CHILD_KEY);
  } catch {
    return null;
  }
};

const writeSelectedChild = (childId: string) => {
  try {
    window.localStorage.setItem(SELECTED_CHILD_KEY, childId);
  } catch {
    // 無痕模式或被封鎖：記不住就算了，下次回到第一個孩子
  }
};

/**
 * 這個孩子最常拿到的加分項目，排最前面的就是家長最常按的。
 * 次數相同時照設定頁的順序；紀錄不夠就用設定頁的順序補滿。
 */
const getQuickItems = (data: AppState, childId: string): ScoreItem[] => {
  const positiveItems = data.scoreItems.filter((item) => item.type === ScoreType.POSITIVE);
  const cutoff = Date.now() - QUICK_LOOKBACK_DAYS * 24 * 60 * 60 * 1000;
  const counts = new Map<string, number>();
  data.records.forEach((record) => {
    if (record.childId !== childId || record.timestamp < cutoff || record.pointsChange <= 0) return;
    counts.set(record.itemId, (counts.get(record.itemId) ?? 0) + 1);
  });
  return positiveItems
    .map((item, index) => ({ item, index, count: counts.get(item.id) ?? 0 }))
    .sort((a, b) => b.count - a.count || a.index - b.index)
    .slice(0, QUICK_ITEM_COUNT)
    .map(({ item }) => item);
};

/**
 * 家長首頁（裁判席）。
 *
 * 原本兩張計分卡各佔半個螢幕，集點卡、目標都被推到第二頁。現在：
 * 1. 一排分數，同時也是「現在幫誰記」的切換鈕；
 * 2. 需要家長決定的事（到期目標、集滿的集點卡）兩個孩子一起收在「待處理」；
 * 3. 選中孩子最常用的加分項目一鍵記，其餘進完整視窗；
 * 4. 選中孩子的集點卡、獎勵卡、進行中目標。
 */
export const ParentHome: React.FC<ParentHomeProps> = ({
  currentUser,
  data,
  children,
  teamColors,
  onQuickAdd,
  onOpenLogger,
  onOpenRedeem,
  onAdjustStamp,
  onRedeemStampCard,
  onRedeemRewardCard,
  onResolveGoal,
}) => {
  const [selectedId, setSelectedId] = useState<string>(() => {
    const saved = readSelectedChild();
    return children.some((child) => child.id === saved) ? (saved as string) : children[0]?.id ?? '';
  });

  // 孩子名單變了（例如資料重設）而選中的不在了，退回第一個
  useEffect(() => {
    if (!children.some((child) => child.id === selectedId) && children[0]) setSelectedId(children[0].id);
  }, [children, selectedId]);

  const selectChild = (childId: string) => {
    setSelectedId(childId);
    writeSelectedChild(childId);
  };

  const today = getTodayDateKey();
  const selectedIndex = Math.max(0, children.findIndex((child) => child.id === selectedId));
  const selected = children[selectedIndex];
  const teamText = teamColors[selectedIndex % teamColors.length] === 'purple' ? 'text-bey-purple' : 'text-bey-orange';

  const quickItems = useMemo(
    () => (selected ? getQuickItems(data, selected.id) : []),
    [data, selected],
  );

  // 待處理：不分孩子，家長一眼看完需要決定的事
  const childIds = new Set(children.map((child) => child.id));
  const pendingGoals = data.goalRewards.filter((goal) => childIds.has(goal.childId) && isGoalPendingDecision(goal, today));
  const fullStampCards = children.flatMap((child) => getActiveStampCards(data.stampCards, child.id).filter(isStampCardComplete));
  const todoCount = pendingGoals.length + fullStampCards.length;
  const nameOf = (childId: string) => children.find((child) => child.id === childId)?.name ?? '';

  if (!selected) return null;

  const stampCards = getActiveStampCards(data.stampCards, selected.id).filter((card) => !isStampCardComplete(card));
  const rewardCards = getActiveRewardCards(data.rewardCards, selected.id);
  const activeGoals = data.goalRewards.filter((goal) => goal.childId === selected.id && isGoalWithinActiveWindow(goal, today));

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-black leading-tight text-bey-ink md:text-xl">
          {new Date().getHours() < 12 ? '早安' : '你好'}，<span className="text-bey-cyan">{currentUser.name}</span>
        </h2>
        <span className="flex-shrink-0 text-xs font-normal text-bey-dim">
          {new Date().toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric', weekday: 'short' })}
        </span>
      </div>

      {/* 分數列 = 孩子切換。選中的用青色框（青色 = 作用中），分數維持隊色 */}
      <div className={`grid gap-2 ${children.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`} role="group" aria-label="選擇要記錄的孩子">
        {children.map((child, index) => {
          const isSelected = child.id === selected.id;
          const purple = teamColors[index % teamColors.length] === 'purple';
          const discountCount = getUnusedDiscountCards(data.discountCards, child.id).length;
          return (
            <button
              key={child.id}
              type="button"
              onClick={() => selectChild(child.id)}
              aria-pressed={isSelected}
              aria-label={`${child.name}，${calculateScore(child.id, data.records)} 分，5 折卡 ${discountCount} 張`}
              className={`relative overflow-hidden rounded-2xl border-2 bg-bey-panel px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bey-cyan ${
                isSelected ? 'border-bey-cyan' : 'border-bey-steel hover:border-bey-ink/30'
              }`}
            >
              <span className={`absolute inset-x-0 top-0 h-[3px] ${purple ? 'bg-bey-purple' : 'bg-bey-orange'}`} aria-hidden="true" />
              <span className="flex items-center justify-between gap-2">
                <span className={`truncate text-sm font-bold ${isSelected ? 'text-bey-ink' : 'text-bey-dim'}`}>
                  <span aria-hidden="true">{child.avatar}</span> {child.name}
                </span>
                {isSelected && <Icons.Check size={16} className="flex-shrink-0 text-bey-cyan" aria-hidden="true" />}
              </span>
              <span className="mt-0.5 flex items-baseline gap-1">
                <span className={`text-3xl font-bold italic leading-none tabular-nums ${purple ? 'text-bey-purple glow-purple' : 'text-bey-orange glow-orange'}`}>
                  {calculateScore(child.id, data.records)}
                </span>
                <span className="font-display text-[10px] font-bold tracking-widest text-bey-dim">PTS</span>
              </span>
              <span className={`mt-1 block text-xs font-normal ${discountCount > 0 ? 'text-bey-ink' : 'text-bey-dim'}`}>
                🎟️ 5 折卡 {discountCount} 張
              </span>
            </button>
          );
        })}
      </div>

      {todoCount > 0 && (
        <section className="rounded-2xl border border-bey-yellow/50 bg-bey-panel p-3" aria-labelledby="parent-todo">
          <h3 id="parent-todo" className="mb-2 flex items-center gap-1.5 text-sm font-bold text-bey-yellow">
            <Icons.Bell size={16} aria-hidden="true" />
            待處理 {todoCount}
          </h3>
          <ul className="space-y-2">
            {pendingGoals.map((goal) => (
              <li key={goal.id} className="rounded-xl bg-bey-deep/45 p-2.5">
                <p className="text-xs font-normal text-bey-dim">{nameOf(goal.childId)}・目標到期，達成了嗎？</p>
                <p className="text-sm font-bold leading-snug text-bey-ink">{goal.targetText}</p>
                <div className="mt-2 flex gap-1.5">
                  <Button size="sm" variant="primary" className="flex-1" onClick={() => onResolveGoal(goal, GoalRewardStatus.ACHIEVED)} icon={<Icons.Check size={16} />}>
                    達成
                  </Button>
                  <Button size="sm" variant="outline" className="flex-1 text-bey-red hover:border-bey-red/50 hover:text-bey-red" onClick={() => onResolveGoal(goal, GoalRewardStatus.NOT_ACHIEVED)}>
                    未達成
                  </Button>
                </div>
              </li>
            ))}
            {fullStampCards.map((card) => (
              <li key={card.id} className="flex items-center gap-2 rounded-xl bg-bey-deep/45 p-2.5">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-normal text-bey-dim">{nameOf(card.childId)}・{card.title} 集滿了</p>
                  <p className="truncate text-sm font-bold text-bey-ink">{card.rewardIcon || '🎁'} {card.rewardLabel}</p>
                </div>
                <Button size="sm" variant="reward" className="flex-shrink-0" onClick={() => onRedeemStampCard(card)} icon={<Icons.Gift size={16} />}>
                  兌換
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 選中孩子的操作 */}
      <section className="rounded-2xl border border-bey-steel bg-bey-panel p-3" aria-labelledby="parent-actions">
        <h3 id="parent-actions" className="mb-2 text-sm font-bold text-bey-ink">
          幫 <span className={teamText}>{selected.name}</span> 記錄
        </h3>

        {quickItems.length > 0 && (
          <>
            <p className="mb-1.5 text-xs font-normal text-bey-dim">常用加分・點一下就記</p>
            <div className="mb-2 grid grid-cols-3 gap-1.5">
              {quickItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onQuickAdd(selected.id, item)}
                  aria-label={`${selected.name} ${item.label} 加 ${item.points} 分`}
                  className="flex min-h-[4.25rem] flex-col items-center justify-center gap-0.5 rounded-xl border border-bey-steel border-b-[3px] bg-bey-paper px-1 py-1.5 transition-transform hover:border-bey-lime/60 active:translate-y-[3px] active:border-b focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bey-cyan"
                >
                  <span className="text-xl leading-none" aria-hidden="true">{item.icon || '⭐'}</span>
                  <span className="w-full truncate text-center text-xs font-bold text-bey-ink">{item.label}</span>
                  <span className="text-xs font-bold tabular-nums text-bey-lime">+{item.points}</span>
                </button>
              ))}
            </div>
          </>
        )}

        <div className="grid grid-cols-4 gap-1.5">
          <Button variant="success" className="col-span-2" onClick={() => onOpenLogger(selected.id, 'POSITIVE')}>
            ＋ 更多加分
          </Button>
          <Button
            variant="outline"
            className="px-1 text-sm text-bey-red hover:border-bey-red/50 hover:text-bey-red"
            onClick={() => onOpenLogger(selected.id, 'NEGATIVE')}
          >
            − 扣分
          </Button>
          <Button variant="reward" className="px-1 text-sm" onClick={() => onOpenRedeem(selected.id)}>
            兌換
          </Button>
        </div>
      </section>

      {/* 選中孩子的卡片與目標 */}
      {(stampCards.length > 0 || rewardCards.length > 0 || activeGoals.length > 0) && (
        <section className="rounded-2xl border border-bey-steel bg-bey-panel p-3" aria-labelledby="parent-cards">
          <h3 id="parent-cards" className="mb-2 text-sm font-bold text-bey-ink">{selected.name}的卡片與目標</h3>
          <ul className="space-y-1.5">
            {stampCards.map((card) => {
              const filled = Math.min(card.stamps, card.targetStamps);
              return (
                <li key={card.id} className="rounded-xl bg-bey-deep/35 p-2.5">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <p className="min-w-0 truncate text-sm font-bold text-bey-ink">
                      <span className="mr-1 text-xs font-bold text-bey-yellow">集點</span>
                      {card.title}
                    </p>
                    <span className="flex-shrink-0 text-xs font-bold tabular-nums text-bey-dim">{filled}/{card.targetStamps}</span>
                  </div>
                  <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-bey-paper" aria-hidden="true">
                    <div className="h-full rounded-full bg-bey-yellow transition-[width] duration-300" style={{ width: `${(filled / card.targetStamps) * 100}%` }} />
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => onAdjustStamp(card, -1)}
                      disabled={card.stamps <= 0}
                      aria-label={`${card.title} 收回一章`}
                      className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg border border-bey-steel bg-bey-paper text-sm font-bold text-bey-dim transition-colors hover:text-bey-ink disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bey-cyan"
                    >
                      −1
                    </button>
                    <Button variant="primary" className="flex-1" onClick={() => onAdjustStamp(card, 1)} icon={<Icons.Stamp size={16} />}>
                      蓋章 +1
                    </Button>
                  </div>
                </li>
              );
            })}
            {rewardCards.map((card) => (
              <li key={card.id} className="flex items-center gap-2 rounded-xl bg-bey-deep/35 p-2.5">
                <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-bey-paper text-lg" aria-hidden="true">{card.rewardIcon || '🎁'}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-normal text-bey-dim"><span className="font-bold text-bey-yellow">獎勵卡</span>・{card.title}</p>
                  <p className="truncate text-sm font-bold text-bey-ink">{card.rewardLabel}</p>
                </div>
                <Button size="sm" variant="outline" className="flex-shrink-0" onClick={() => onRedeemRewardCard(card)}>
                  兌換
                </Button>
              </li>
            ))}
            {activeGoals.map((goal) => (
              <li key={goal.id} className="flex items-center gap-2 rounded-xl bg-bey-deep/35 p-2.5">
                <Icons.Calendar size={16} className="flex-shrink-0 text-bey-yellow" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold leading-snug text-bey-ink">{goal.targetText}</p>
                  <p className="text-xs font-normal text-bey-dim">目標進行中・{formatGoalDateRange(goal)}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};
