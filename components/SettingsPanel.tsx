import React, { useState, useEffect } from 'react';
import {
  AppState,
  DiscountCard,
  GoalReward,
  GoalRewardStatus,
  RewardCard,
  RewardCardStatus,
  RewardItem,
  ScoreCategory,
  ScoreItem,
  ScoreType,
  StampCard,
  StampCardStatus,
  User,
  UserRole,
} from '../types';
import { Card } from './ui/Card';
import { Button } from './ui/Button';
import { Icons } from './Icons';
import { ConfirmationModal } from './ui/ConfirmationModal';
import {
  formatGoalDateRange,
  getGoalDisplayGroup,
  getGoalRewardStatusLabel,
  getScoreCategoryChipClassName,
  getScoreCategoryLabel,
  getTodayDateKey,
  groupScoreItemsByCategory,
  isStampCardComplete,
  SCORE_CATEGORY_OPTIONS,
  adjustStampCardStamps,
  issueGoalDiscountCard,
  markStampCardRedeemed,
  resolveGoalReward,
} from '../services/familyUtils';

interface SettingsPanelProps {
  appData: AppState;
  onUpdateItems: (updater: (items: ScoreItem[]) => ScoreItem[]) => void;
  onUpdateRewardItems: (updater: (items: RewardItem[]) => RewardItem[]) => void;
  onUpdateGoalRewards: (updater: (items: GoalReward[]) => GoalReward[]) => void;
  onUpdateDiscountCards: (updater: (items: DiscountCard[]) => DiscountCard[]) => void;
  onUpdateRewardCards: (updater: (items: RewardCard[]) => RewardCard[]) => void;
  onUpdateStampCards: (updater: (items: StampCard[]) => StampCard[]) => void;
  resolver: User;
}

type SettingsTabKey = 'goals' | 'scoreItems' | 'rewards' | 'rewardCards' | 'stampCards';
type SettingsGroupKey = 'cards' | 'scoring';

const SCORE_ICON_OPTIONS = [
  { icon: '⭐', label: '通用' },
  { icon: '📚', label: '學習' },
  { icon: '🧹', label: '家事' },
  { icon: '🤝', label: '合作' },
  { icon: '🏃', label: '活動' },
  { icon: '🌱', label: '習慣' },
  { icon: '🎨', label: '才藝' },
  { icon: '⏰', label: '作息' },
] as const;

const REWARD_ICON_OPTIONS = [
  { icon: '🎁', label: '通用' },
  { icon: '🎮', label: '遊戲' },
  { icon: '🍦', label: '點心' },
  { icon: '🎬', label: '影音' },
  { icon: '🛍️', label: '購物' },
  { icon: '🏖️', label: '出遊' },
  { icon: '🎵', label: '音樂' },
  { icon: '⚽', label: '運動' },
] as const;

const STAMP_ICON_OPTIONS = [
  { icon: '🎁', label: '通用' },
  { icon: '📚', label: '書籍' },
  { icon: '🧸', label: '玩具' },
  { icon: '🚲', label: '戶外' },
  { icon: '🎨', label: '創作' },
  { icon: '🍰', label: '點心' },
  { icon: '🎮', label: '遊戲' },
  { icon: '⚽', label: '運動' },
] as const;

/**
 * 設定頁分組：把原本散落的頁籤收斂成兩大群組，群組內再用次頁籤切換。
 */
const SETTINGS_GROUPS: {
  key: SettingsGroupKey;
  label: string;
  description: string;
  tabs: { key: SettingsTabKey; label: string; Icon: React.FC<{ size?: number }> }[];
}[] = [
  {
    key: 'cards',
    label: '目標與卡片',
    description: '安排階段目標，並管理孩子獲得的收藏卡。',
    tabs: [
      { key: 'goals', label: '目標', Icon: Icons.Calendar },
      { key: 'rewardCards', label: '獎勵卡', Icon: Icons.Award },
      { key: 'stampCards', label: '集點卡', Icon: Icons.Stamp },
    ],
  },
  {
    key: 'scoring',
    label: '積分與兌換',
    description: '設定加扣分規則，以及孩子可兌換的獎勵。',
    tabs: [
      { key: 'scoreItems', label: '評分項目', Icon: Icons.ClipboardList },
      { key: 'rewards', label: '獎勵管理', Icon: Icons.Gift },
    ],
  },
];

const getDefaultGoalDateRange = () => {
  const now = new Date();
  const day = now.getDay();
  const monday = new Date(now);
  const offsetToMonday = day === 0 ? -6 : 1 - day;
  monday.setDate(now.getDate() + offsetToMonday);
  monday.setHours(0, 0, 0, 0);

  const friday = new Date(monday);
  friday.setDate(monday.getDate() + 4);

  return {
    startDate: getTodayDateKey(monday),
    endDate: getTodayDateKey(friday),
  };
};

/**
 * 設定面板元件
 * 提供家長管理評分項目、獎勵項目、目標與卡片
 */
export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  appData,
  onUpdateItems,
  onUpdateRewardItems,
  onUpdateGoalRewards,
  onUpdateDiscountCards,
  onUpdateRewardCards,
  onUpdateStampCards,
  resolver,
}) => {
  // --- 新增評分項目的暫存狀態 ---
  const [newItem, setNewItem] = useState<Partial<ScoreItem>>({
    label: '',
    points: 5,
    type: ScoreType.POSITIVE,
    category: ScoreCategory.DAILY,
    icon: '⭐'
  });

  // --- 新增獎勵項目的暫存狀態 (New) ---
  const [newReward, setNewReward] = useState<Partial<RewardItem>>({
    label: '',
    points: 30,
    icon: '🎁'
  });

  const childUsers = appData.users.filter((user) => user.role === UserRole.CHILD);
  const childUserIdsKey = childUsers.map((user) => user.id).join('|');
  const defaultGoalDateRange = getDefaultGoalDateRange();

  const [newGoal, setNewGoal] = useState({
    childId: childUsers[0]?.id ?? '',
    startDate: defaultGoalDateRange.startDate,
    endDate: defaultGoalDateRange.endDate,
    targetText: '',
  });

  // --- 新增獎勵卡的暫存狀態 ---
  const [newRewardCard, setNewRewardCard] = useState<{
    childId: string;
    title: string;
    rewardType: 'ITEM' | 'CUSTOM';
    rewardItemId: string;
    customLabel: string;
    customIcon: string;
  }>({
    childId: childUsers[0]?.id ?? '',
    title: '',
    rewardType: 'ITEM',
    rewardItemId: appData.rewardItems[0]?.id ?? '',
    customLabel: '',
    customIcon: '🎁',
  });

  // --- 新增集點卡的暫存狀態 ---
  const [newStampCard, setNewStampCard] = useState<{
    childId: string;
    title: string;
    targetStamps: number;
    rewardLabel: string;
    rewardIcon: string;
  }>({
    childId: childUsers[0]?.id ?? '',
    title: '',
    targetStamps: 5,
    rewardLabel: '',
    rewardIcon: '🎁',
  });

  const [activeTab, setActiveTab] = useState<SettingsTabKey>('goals');
  // 新增表單預設收起：平常進設定是來看、改現有的東西，表單擋在最上面要一直往下捲
  const [addOpen, setAddOpen] = useState(false);
  useEffect(() => setAddOpen(false), [activeTab]);

  // --- Modal 狀態管理 ---
  const [modalConfig, setModalConfig] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm?: () => void;
    isAlert?: boolean;
    variant?: 'primary' | 'danger';
  }>({
    isOpen: false,
    title: '',
    message: '',
  });

  const closeModal = () => setModalConfig(prev => ({ ...prev, isOpen: false }));

  useEffect(() => {
    if (!childUsers.length) return;

    const resolveChildId = (id: string) =>
      childUsers.some((user) => user.id === id) ? id : childUsers[0].id;

    setNewGoal((prev) => {
      const nextChildId = resolveChildId(prev.childId);
      return nextChildId === prev.childId ? prev : { ...prev, childId: nextChildId };
    });
    setNewRewardCard((prev) => {
      const nextChildId = resolveChildId(prev.childId);
      return nextChildId === prev.childId ? prev : { ...prev, childId: nextChildId };
    });
    setNewStampCard((prev) => {
      const nextChildId = resolveChildId(prev.childId);
      return nextChildId === prev.childId ? prev : { ...prev, childId: nextChildId };
    });
  }, [childUserIdsKey]);

  // === 評分項目邏輯 ===
  
  const handleDeleteScoreItem = (id: string) => {
    setModalConfig({
      isOpen: true,
      title: '刪除確認',
      message: '確定要刪除這個評分項目嗎？刪除後無法復原。',
      variant: 'danger',
      onConfirm: () => {
        onUpdateItems((items) => items.filter(i => i.id !== id));
      }
    });
  };

  const handleAddScoreItem = () => {
    if (!newItem.label || !newItem.points) return;
    
    const item: ScoreItem = {
      id: Date.now().toString(),
      label: newItem.label,
      points: Number(newItem.points),
      type: newItem.type || ScoreType.POSITIVE,
      category: newItem.category || ScoreCategory.DAILY,
      icon: newItem.icon
    };

    onUpdateItems((items) => [...items, item]);
    setNewItem((prev) => ({
      label: '',
      points: 5,
      type: prev.type ?? ScoreType.POSITIVE,
      category: prev.category ?? ScoreCategory.DAILY,
      icon: prev.icon ?? '⭐',
    }));
  };

  const handleSaveScoreItem = (id: string, changes: Pick<ScoreItem, 'label' | 'points' | 'category'>) => {
    onUpdateItems((items) => items.map((item) => (item.id === id ? { ...item, ...changes } : item)));
  };

  const handleSaveRewardItem = (id: string, changes: Pick<RewardItem, 'label' | 'points'>) => {
    onUpdateRewardItems((items) => items.map((item) => (item.id === id ? { ...item, ...changes } : item)));
  };

  // === 獎勵項目邏輯 (New) ===

  const handleDeleteRewardItem = (id: string) => {
    setModalConfig({
      isOpen: true,
      title: '刪除確認',
      message: '確定要刪除這個獎勵項目嗎？',
      variant: 'danger',
      onConfirm: () => {
        onUpdateRewardItems((items) => items.filter(i => i.id !== id));
      }
    });
  };

  const handleAddRewardItem = () => {
    if (!newReward.label || !newReward.points) return;

    const item: RewardItem = {
        id: Date.now().toString(),
        label: newReward.label,
        points: Number(newReward.points),
        icon: newReward.icon
    };

    onUpdateRewardItems((items) => [...items, item]);
    setNewReward({ label: '', points: 30, icon: '🎁' });
  };

  const handleAddGoalReward = () => {
    if (!newGoal.childId || !newGoal.targetText.trim() || !newGoal.startDate || !newGoal.endDate) {
      return;
    }

    if (newGoal.startDate > newGoal.endDate) {
      setModalConfig({
        isOpen: true,
        title: '日期設定錯誤',
        message: '起始日期不能晚於結束日期。',
        isAlert: true,
        variant: 'danger',
      });
      return;
    }

    const goal: GoalReward = {
      id: Date.now().toString(),
      childId: newGoal.childId,
      targetText: newGoal.targetText.trim(),
      startDate: newGoal.startDate,
      endDate: newGoal.endDate,
      status: GoalRewardStatus.ACTIVE,
      createdAt: Date.now(),
    };

    onUpdateGoalRewards((items) => [...items, goal]);
    setNewGoal({
      childId: newGoal.childId,
      startDate: getDefaultGoalDateRange().startDate,
      endDate: getDefaultGoalDateRange().endDate,
      targetText: '',
    });
  };

  const handleResolveGoalReward = (goal: GoalReward, status: GoalRewardStatus.ACHIEVED | GoalRewardStatus.NOT_ACHIEVED) => {
    const title = status === GoalRewardStatus.ACHIEVED ? '確認達成目標' : '確認未達成';
    const message = status === GoalRewardStatus.ACHIEVED
      ? '確認後會立即發放一張 5 折卡，且同一個目標只會發一次。'
      : '確認後此目標會標記為未達成，不會發放 5 折卡。';

    setModalConfig({
      isOpen: true,
      title,
      message,
      variant: status === GoalRewardStatus.ACHIEVED ? 'primary' : 'danger',
      onConfirm: () => {
        const resolvedAt = Date.now();
        onUpdateGoalRewards((items) => resolveGoalReward(items, goal.id, status, resolver, resolvedAt));
        if (status === GoalRewardStatus.ACHIEVED) {
          onUpdateDiscountCards((items) => issueGoalDiscountCard(items, goal, resolvedAt));
        }
      },
    });
  };

  const handleDeleteGoalReward = (goalId: string) => {
    setModalConfig({
      isOpen: true,
      title: '刪除目標',
      message: '確定要刪除這個未判定目標嗎？刪除後無法復原。',
      variant: 'danger',
      onConfirm: () => {
        onUpdateGoalRewards((items) => items.filter((item) => item.id !== goalId));
      },
    });
  };

  // === 獎勵卡邏輯 ===

  const handleIssueRewardCard = () => {
    if (!newRewardCard.childId || !newRewardCard.title.trim()) return;

    let rewardLabel = '';
    let rewardIcon: string | undefined;
    let rewardItemId: string | null = null;

    if (newRewardCard.rewardType === 'ITEM') {
      const reward = appData.rewardItems.find((item) => item.id === newRewardCard.rewardItemId);
      if (!reward) {
        setModalConfig({
          isOpen: true,
          title: '請先選擇獎勵',
          message: '找不到選定的獎勵項目，請重新選擇或改用自訂內容。',
          isAlert: true,
          variant: 'danger',
        });
        return;
      }
      rewardLabel = reward.label;
      rewardIcon = reward.icon;
      rewardItemId = reward.id;
    } else {
      if (!newRewardCard.customLabel.trim()) return;
      rewardLabel = newRewardCard.customLabel.trim();
      rewardIcon = newRewardCard.customIcon;
    }

    const card: RewardCard = {
      id: Date.now().toString(),
      childId: newRewardCard.childId,
      title: newRewardCard.title.trim(),
      rewardType: newRewardCard.rewardType,
      rewardItemId,
      rewardLabel,
      rewardIcon,
      status: RewardCardStatus.ACTIVE,
      issuedAt: Date.now(),
      issuedById: resolver.id,
      issuedByName: resolver.name,
    };

    onUpdateRewardCards((items) => [...items, card]);
    setNewRewardCard((prev) => ({ ...prev, title: '', customLabel: '', customIcon: '🎁' }));
  };

  const handleDeleteRewardCard = (cardId: string) => {
    setModalConfig({
      isOpen: true,
      title: '刪除獎勵卡',
      message: '確定要刪除這張獎勵卡嗎？刪除後無法復原。',
      variant: 'danger',
      onConfirm: () => {
        onUpdateRewardCards((items) => items.filter((item) => item.id !== cardId));
      },
    });
  };

  // === 集點卡邏輯 ===

  const handleAddStampCard = () => {
    if (!newStampCard.childId || !newStampCard.title.trim() || !newStampCard.rewardLabel.trim()) return;
    if (!newStampCard.targetStamps || newStampCard.targetStamps < 1) return;

    const card: StampCard = {
      id: Date.now().toString(),
      childId: newStampCard.childId,
      title: newStampCard.title.trim(),
      targetStamps: Number(newStampCard.targetStamps),
      stamps: 0,
      rewardLabel: newStampCard.rewardLabel.trim(),
      rewardIcon: newStampCard.rewardIcon,
      status: StampCardStatus.ACTIVE,
      createdAt: Date.now(),
    };

    onUpdateStampCards((items) => [...items, card]);
    setNewStampCard((prev) => ({ ...prev, title: '', rewardLabel: '', rewardIcon: '🎁' }));
  };

  const handleAdjustStamp = (card: StampCard, delta: number) => {
    onUpdateStampCards((items) => adjustStampCardStamps(items, card.id, delta));
  };

  const handleRedeemStampCard = (card: StampCard) => {
    setModalConfig({
      isOpen: true,
      title: '兌換集點卡',
      message: `確定要兌換「${card.title}」的禮物「${card.rewardLabel}」嗎？兌換後卡片會標記為已兌換並保留紀錄。`,
      variant: 'primary',
      onConfirm: () => {
        // 時間在外面先取好：updater 等雲端確認時可能被重套，每次都要得到同一個結果
        const redeemedAt = Date.now();
        onUpdateStampCards((items) => markStampCardRedeemed(items, card.id, resolver, redeemedAt));
      },
    });
  };

  const handleDeleteStampCard = (cardId: string) => {
    setModalConfig({
      isOpen: true,
      title: '刪除集點卡',
      message: '確定要刪除這張集點卡嗎？刪除後無法復原。',
      variant: 'danger',
      onConfirm: () => {
        onUpdateStampCards((items) => items.filter((item) => item.id !== cardId));
      },
    });
  };

  // 篩選出加分與扣分項目以便分組顯示
  const scoreType = newItem.type ?? ScoreType.POSITIVE;
  const visibleItemsByCategory = groupScoreItemsByCategory(appData.scoreItems, scoreType);
  const visibleScoreItemCount = appData.scoreItems.filter((item) => item.type === scoreType).length;
  const today = getTodayDateKey();
  const goalRewards = [...appData.goalRewards].sort((a, b) => b.createdAt - a.createdAt);
  const activeGoals = goalRewards.filter((goal) => getGoalDisplayGroup(goal, today) === 'active');
  const pendingGoals = goalRewards.filter((goal) => getGoalDisplayGroup(goal, today) === 'pending');
  const achievedGoals = goalRewards
    .filter((goal) => getGoalDisplayGroup(goal, today) === 'achieved')
    .slice(0, 5);
  const notAchievedGoals = goalRewards
    .filter((goal) => getGoalDisplayGroup(goal, today) === 'notAchieved')
    .slice(0, 5);

  const childNameById = (id: string) => appData.users.find((user) => user.id === id)?.name ?? '未指定孩子';

  const sortedRewardCards = [...appData.rewardCards].sort((a, b) => b.issuedAt - a.issuedAt);
  const activeRewardCards = sortedRewardCards.filter((card) => card.status === RewardCardStatus.ACTIVE);
  const redeemedRewardCards = sortedRewardCards
    .filter((card) => card.status === RewardCardStatus.REDEEMED)
    .slice(0, 8);

  const sortedStampCards = [...appData.stampCards].sort((a, b) => b.createdAt - a.createdAt);
  const activeStampCards = sortedStampCards.filter((card) => card.status === StampCardStatus.ACTIVE);
  const redeemedStampCards = sortedStampCards
    .filter((card) => card.status === StampCardStatus.REDEEMED)
    .slice(0, 8);
  const currentSettingsGroup = SETTINGS_GROUPS.find((group) => group.tabs.some((tab) => tab.key === activeTab))
    ?? SETTINGS_GROUPS[0];
  const currentSettingsTab = currentSettingsGroup.tabs.find((tab) => tab.key === activeTab)
    ?? currentSettingsGroup.tabs[0];
  const CurrentSettingsIcon = currentSettingsTab.Icon;

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[13rem_minmax(0,1fr)]">
      <aside className="sticky top-4 hidden rounded-2xl bg-bey-paper p-3 soft-card lg:block">
        <div className="flex items-center gap-2 border-b border-bey-steel px-2 pb-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-bey-cyan/15 text-bey-cyan"><Icons.Settings size={18} /></span>
          <div>
            <h2 className="text-base font-black text-bey-ink">設定中心</h2>
            <p className="text-xs font-normal text-bey-dim">依功能分類管理</p>
          </div>
        </div>
        <nav className="mt-3 space-y-4" aria-label="設定項目">
          {SETTINGS_GROUPS.map((group) => (
            <section key={group.key} aria-labelledby={`settings-group-${group.key}`}>
              <h3 id={`settings-group-${group.key}`} className="mb-1 px-2 text-xs font-bold text-bey-dim">{group.label}</h3>
              <div className="space-y-1">
                {group.tabs.map((tab) => {
                  const TabIcon = tab.Icon;
                  const selected = activeTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setActiveTab(tab.key)}
                      aria-current={selected ? 'page' : undefined}
                      className={`flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm font-bold transition-colors ${selected ? 'bg-bey-cyan/15 text-bey-cyan' : 'text-bey-dim hover:bg-bey-deep hover:text-bey-ink'}`}
                    >
                      <TabIcon size={17} />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </nav>
      </aside>

      <div className="min-w-0 space-y-4">
        <div className="sticky top-14 z-20 rounded-2xl bg-bey-paper p-2 soft-card lg:hidden">
          <div className="flex flex-wrap gap-1" aria-label="設定項目">
            {SETTINGS_GROUPS.flatMap((group) => group.tabs).map((tab) => {
              const TabIcon = tab.Icon;
              const selected = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  aria-current={selected ? 'page' : undefined}
                  className={`inline-flex min-h-11 flex-shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition-colors ${selected ? 'bg-bey-cyan text-bey-void' : 'text-bey-dim hover:bg-bey-panel hover:text-bey-ink'}`}
                >
                  <TabIcon size={15} />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <header className="flex items-start gap-3 px-1">
          <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-bey-cyan/15 text-bey-cyan"><CurrentSettingsIcon size={20} /></span>
          <div>
            <h2 className="text-lg font-black text-bey-ink">{currentSettingsTab.label}</h2>
            <p className="mt-0.5 text-sm font-normal text-bey-dim">{currentSettingsGroup.description}</p>
          </div>
        </header>

      {activeTab === 'goals' && (
        <Card title="🎯 目標獎勵管理" className="bg-bey-yellow/10 border-bey-yellow/40">
          <AddFormToggle label="新增目標" open={addOpen} onToggle={setAddOpen}>
            <div className="space-y-4">
              <ChildRadioGroup
                name="goal-child"
                label="這個目標屬於誰？"
                value={newGoal.childId}
                childrenUsers={childUsers}
                onChange={(childId) => setNewGoal({ ...newGoal, childId })}
                accent="yellow"
              />
              <div className="grid grid-cols-2 gap-2 md:col-span-2">
                <div className="min-w-0">
                  <label className="mb-1 ml-1 block text-xs font-bold text-bey-ink">開始日期</label>
                  <input
                    type="date"
                    value={newGoal.startDate}
                    onChange={(e) => setNewGoal({ ...newGoal, startDate: e.target.value })}
                    className="compact-date-input block min-h-11 min-w-0 w-full max-w-full rounded-xl border border-bey-steel bg-bey-paper px-2 py-2 text-sm font-bold text-bey-ink outline-none focus:border-bey-cyan focus:ring-2 focus:ring-bey-cyan/20"
                  />
                </div>
                <div className="min-w-0">
                  <label className="mb-1 ml-1 block text-xs font-bold text-bey-ink">結束日期</label>
                  <input
                    type="date"
                    value={newGoal.endDate}
                    onChange={(e) => setNewGoal({ ...newGoal, endDate: e.target.value })}
                    className="compact-date-input block min-h-11 min-w-0 w-full max-w-full rounded-xl border border-bey-steel bg-bey-paper px-2 py-2 text-sm font-bold text-bey-ink outline-none focus:border-bey-cyan focus:ring-2 focus:ring-bey-cyan/20"
                  />
                </div>
              </div>
              <div className="space-y-4">
                <div>
                <label className="block text-sm font-bold text-bey-ink mb-2 ml-1">目標內容</label>
                  <input
                    type="text"
                    value={newGoal.targetText}
                    onChange={(e) => setNewGoal({ ...newGoal, targetText: e.target.value })}
                    className="w-full px-3 py-2.5 border border-bey-steel rounded-xl focus:ring-2 focus:ring-bey-cyan/20 focus:border-bey-cyan outline-none bg-bey-paper text-bey-ink font-bold"
                    placeholder="例如：這週每天主動整理書包"
                  />
                </div>
                <div className="flex justify-end">
                  <Button onClick={handleAddGoalReward} className="bg-bey-yellow text-bey-void border-bey-yellowDark hover:bg-bey-yellow/90 min-w-[11rem]" icon={<Icons.Plus size={20} />}>
                      新增目標
                  </Button>
                </div>
              </div>
            </div>
          </AddFormToggle>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 md:gap-4">
              <GoalSection
                title="進行中"
                goals={activeGoals}
                users={appData.users}
                appData={appData}
                emptyText="目前沒有進行中的目標"
                actionRenderer={(goal) => (
                  <>
                    <Button size="sm" variant="primary" onClick={() => handleResolveGoalReward(goal, GoalRewardStatus.ACHIEVED)}>
                      標記達成
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-bey-red hover:border-bey-red/50 hover:text-bey-red"
                      onClick={() => handleResolveGoalReward(goal, GoalRewardStatus.NOT_ACHIEVED)}
                    >
                      標記未達成
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => handleDeleteGoalReward(goal.id)}>
                      刪除
                    </Button>
                  </>
                )}
              />
              <GoalSection
                title="已截止待判定"
                goals={pendingGoals}
                users={appData.users}
                appData={appData}
                emptyText="目前沒有待判定目標"
                actionRenderer={(goal) => (
                  <>
                    <Button size="sm" variant="primary" onClick={() => handleResolveGoalReward(goal, GoalRewardStatus.ACHIEVED)}>
                      標記達成
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-bey-red hover:border-bey-red/50 hover:text-bey-red"
                      onClick={() => handleResolveGoalReward(goal, GoalRewardStatus.NOT_ACHIEVED)}
                    >
                      標記未達成
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => handleDeleteGoalReward(goal.id)}>
                      刪除
                    </Button>
                  </>
                )}
              />
              <GoalSection
                title="已達成（最近 5 筆）"
                goals={achievedGoals}
                users={appData.users}
                appData={appData}
                emptyText="目前沒有已達成目標"
              />
              <GoalSection
                title="未達成（最近 5 筆）"
                goals={notAchievedGoals}
                users={appData.users}
                appData={appData}
                emptyText="目前沒有未達成目標"
              />
            </div>
        </Card>
      )}

      {activeTab === 'scoreItems' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 rounded-2xl border border-bey-steel bg-bey-paper p-1.5 shadow-sm" role="tablist" aria-label="評分類型">
            {[
              { type: ScoreType.POSITIVE, label: '加分', hint: '鼓勵好表現', Icon: Icons.PlusCircle },
              { type: ScoreType.NEGATIVE, label: '扣分', hint: '提醒需改善', Icon: Icons.MinusCircle },
            ].map(({ type, label, hint, Icon }) => {
              const active = scoreType === type;
              return (
                <button
                  key={type}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setNewItem((prev) => ({ ...prev, type }))}
                  className={`flex min-h-12 items-center justify-center gap-2 rounded-xl px-2 py-2 transition-colors ${
                    active
                      ? type === ScoreType.POSITIVE
                        ? 'bg-bey-cyan text-bey-void shadow-sm'
                        : 'bg-bey-red text-bey-void shadow-sm'
                      : 'text-bey-dim hover:bg-bey-deep'
                  }`}
                >
                  <Icon size={18} />
                  <span className="text-left leading-tight">
                    <span className="block text-sm font-bold">{label}</span>
                    <span className={`block text-xs font-bold ${active ? 'text-bey-void' : 'text-bey-dim'}`}>{hint}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <AddFormToggle label={`新增${scoreType === ScoreType.POSITIVE ? '加分' : '扣分'}項目`} open={addOpen} onToggle={setAddOpen} bare>
          <Card
            title={`${scoreType === ScoreType.POSITIVE ? '🌱 新增加分項目' : '🪨 新增扣分項目'}`}
            className={scoreType === ScoreType.POSITIVE ? 'bg-bey-cyan/10 border-bey-cyan/30' : 'bg-bey-red/10 border-bey-red/25'}
          >
            <p className="mb-3 text-xs font-bold leading-relaxed text-bey-dim">
              {scoreType === ScoreType.POSITIVE
                ? '把常見的好行為設成快捷項目，記錄時一點就能加分。'
                : '只保留清楚、可改善的行為，避免孩子看不懂扣分原因。'}
            </p>
            <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-3">
              <div>
                <label className="mb-1.5 ml-1 block text-xs font-bold text-bey-ink">項目名稱</label>
                <input
                  type="text"
                  value={newItem.label}
                  onChange={(e) => setNewItem({ ...newItem, label: e.target.value })}
                  className="w-full rounded-xl border border-bey-steel bg-bey-paper px-3 py-2.5 font-bold text-bey-ink outline-none focus:border-bey-cyan focus:ring-2 focus:ring-bey-cyan/20"
                  placeholder={scoreType === ScoreType.POSITIVE ? '例如：主動整理房間' : '例如：超過約定時間'}
                />
              </div>
              <div>
                <label className="mb-1.5 ml-1 block text-xs font-bold text-bey-ink">點數</label>
                <input
                  type="number"
                  min={1}
                  inputMode="numeric"
                  value={newItem.points}
                  onChange={(e) => setNewItem({ ...newItem, points: Number(e.target.value) })}
                  className="w-full rounded-xl border border-bey-steel bg-bey-paper px-3 py-2.5 text-center font-black text-bey-ink outline-none focus:border-bey-cyan focus:ring-2 focus:ring-bey-cyan/20"
                />
              </div>
            </div>

            <div className="mt-3">
              <label className="mb-1.5 ml-1 block text-xs font-bold text-bey-ink">分類</label>
              <div className="relative">
                <select
                  value={newItem.category}
                  onChange={(e) => setNewItem({ ...newItem, category: Number(e.target.value) as ScoreCategory })}
                  className="w-full appearance-none rounded-xl border border-bey-steel bg-bey-paper py-2.5 pl-3 pr-10 font-bold text-bey-ink outline-none focus:border-bey-blue focus:ring-2 focus:ring-bey-blue/20"
                >
                  {SCORE_CATEGORY_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
                <Icons.ChevronDown size={17} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-bey-dim" />
              </div>
            </div>

            <IconChoiceGrid
              label="代表圖示"
              hint="8 種大方向，之後辨識更快"
              options={SCORE_ICON_OPTIONS}
              value={newItem.icon ?? '⭐'}
              onChange={(icon) => setNewItem({ ...newItem, icon })}
              tone={scoreType === ScoreType.POSITIVE ? 'green' : 'red'}
            />

            <Button
              onClick={handleAddScoreItem}
              className={`mt-3 w-full ${scoreType === ScoreType.POSITIVE ? 'bg-bey-cyan text-bey-void border-bey-cyanDark' : 'bg-bey-red text-bey-void border-[#A32B2B]'}`}
              icon={<Icons.Plus size={18} />}
            >
              新增{scoreType === ScoreType.POSITIVE ? '加分' : '扣分'}項目
            </Button>
          </Card>
          </AddFormToggle>

          <section className="space-y-2" aria-label={`${scoreType === ScoreType.POSITIVE ? '加分' : '扣分'}項目清單`}>
            <div className="flex items-center justify-between px-1">
              <div>
                <h3 className="text-sm font-bold text-bey-ink">目前的{scoreType === ScoreType.POSITIVE ? '加分' : '扣分'}項目</h3>
                <p className="text-xs font-normal text-bey-dim">點鉛筆可以改名稱、分數與分類。</p>
              </div>
              <span className="shrink-0 rounded-full bg-bey-paper px-2.5 py-1 text-xs font-bold text-bey-dim">{visibleScoreItemCount} 項</span>
            </div>

            {visibleScoreItemCount === 0 ? (
              <div className="rounded-2xl border border-dashed border-bey-ink/15 bg-bey-paper/60 py-7 text-center text-sm font-normal text-bey-dim">
                尚未建立{scoreType === ScoreType.POSITIVE ? '加分' : '扣分'}項目
              </div>
            ) : (
              <div className="space-y-3">
                {SCORE_CATEGORY_OPTIONS.map((option) => {
                  const items = visibleItemsByCategory.get(option.value) ?? [];
                  if (!items.length) return null;
                  return (
                    <div key={option.value} className="space-y-1.5">
                      <div className={`inline-flex rounded-lg border px-2.5 py-1 text-xs font-bold ${getScoreCategoryChipClassName(option.value)}`}>
                        {option.label} · {items.length}
                      </div>
                      {items.map((item) => (
                        <EditableItemRow
                          key={item.id}
                          label={item.label}
                          points={item.points}
                          icon={item.icon}
                          kind={item.type === ScoreType.POSITIVE ? 'positive' : 'negative'}
                          category={item.category}
                          onSave={(label, points, category) => handleSaveScoreItem(item.id, { label, points, category: category ?? item.category })}
                          onDelete={() => handleDeleteScoreItem(item.id)}
                        />
                      ))}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'rewards' && (
        <Card title="🎁 獎勵兌換項目管理" className="bg-bey-yellow/10 border-bey-yellow/40">
          <AddFormToggle label="新增獎勵" open={addOpen} onToggle={setAddOpen}>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 md:gap-4 items-end mb-4">
            <div className="col-span-1 md:col-span-2">
                <label className="block text-sm font-bold text-bey-ink mb-2 ml-1">獎勵名稱</label>
                <input 
                type="text" 
                value={newReward.label}
                onChange={e => setNewReward({...newReward, label: e.target.value})}
                className="w-full px-3 py-2.5 border border-bey-steel rounded-xl focus:ring-2 focus:ring-bey-cyan/20 focus:border-bey-cyan outline-none text-bey-ink font-bold bg-bey-paper"
                placeholder="例如：玩 Switch 30分鐘"
                />
            </div>
            <div>
                <label className="block text-sm font-bold text-bey-ink mb-2 ml-1">兌換點數 (成本)</label>
                <input 
                type="number" 
                value={newReward.points}
                onChange={e => setNewReward({...newReward, points: Number(e.target.value)})}
                className="w-full px-3 py-2.5 border border-bey-steel rounded-xl focus:ring-2 focus:ring-bey-cyan/20 focus:border-bey-cyan outline-none text-bey-ink font-bold bg-bey-paper"
                />
            </div>
            <div className="flex items-end">
                <Button onClick={handleAddRewardItem} className="w-full bg-bey-yellow text-bey-void border-bey-yellowDark hover:brightness-110" icon={<Icons.Plus size={20} />}>
                    新增獎勵
                </Button>
            </div>
          </div>

          <IconChoiceGrid
            label="代表圖示"
            hint="依獎勵的大方向選一個即可"
            options={REWARD_ICON_OPTIONS}
            value={newReward.icon ?? '🎁'}
            onChange={(icon) => setNewReward({ ...newReward, icon })}
            tone="purple"
          />
          </AddFormToggle>

          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
             {appData.rewardItems.map(item => (
                <EditableItemRow
                  key={item.id}
                  label={item.label}
                  points={item.points}
                  icon={item.icon || '🎁'}
                  kind="reward"
                  onSave={(label, points) => handleSaveRewardItem(item.id, { label, points })}
                  onDelete={() => handleDeleteRewardItem(item.id)}
                />
             ))}
             {appData.rewardItems.length === 0 && (
                 <div className="col-span-full text-center text-bey-dim py-4 font-bold">沒有獎勵項目</div>
             )}
          </div>
        </Card>
      )}

      {activeTab === 'rewardCards' && (
        <Card title="🎫 獎勵卡管理" className="bg-bey-yellow/10 border-bey-yellow/40">
          <p className="text-sm font-normal text-bey-dim mb-3">
            孩子有特殊表現（例如比賽獲獎）時頒發。頒發時就綁定兌換內容，兌換時<span className="text-bey-yellow">不扣分</span>。
          </p>

          <AddFormToggle label="頒發獎勵卡" open={addOpen} onToggle={setAddOpen}>
          <div className="space-y-3 mb-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4">
              <ChildRadioGroup
                name="reward-card-child"
                label="這張卡要頒給誰？"
                value={newRewardCard.childId}
                childrenUsers={childUsers}
                onChange={(childId) => setNewRewardCard({ ...newRewardCard, childId })}
                accent="pink"
              />
              <div>
                <label className="block text-sm font-bold text-bey-ink mb-2 ml-1">頒發原因</label>
                <input
                  type="text"
                  value={newRewardCard.title}
                  onChange={(e) => setNewRewardCard({ ...newRewardCard, title: e.target.value })}
                  className="w-full px-3 py-2.5 border border-bey-steel rounded-xl focus:ring-2 focus:ring-bey-yellow/30 focus:border-bey-yellow outline-none bg-bey-paper text-bey-ink font-bold"
                  placeholder="例如：美術比賽獲獎"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-bey-ink mb-2 ml-1">兌換內容</label>
              <div className="flex gap-2 mb-3">
                <button
                  type="button"
                  onClick={() => setNewRewardCard({ ...newRewardCard, rewardType: 'ITEM' })}
                  className={`min-h-11 px-4 py-2 rounded-full font-black border transition-all ${newRewardCard.rewardType === 'ITEM' ? 'bg-bey-yellow text-bey-void border-[#A89709]' : 'bg-bey-paper text-bey-dim border-bey-steel hover:border-bey-steel'}`}
                >
                  現有獎勵（免扣分）
                </button>
                <button
                  type="button"
                  onClick={() => setNewRewardCard({ ...newRewardCard, rewardType: 'CUSTOM' })}
                  className={`min-h-11 px-4 py-2 rounded-full font-black border transition-all ${newRewardCard.rewardType === 'CUSTOM' ? 'bg-bey-yellow text-bey-void border-[#A89709]' : 'bg-bey-paper text-bey-dim border-bey-steel hover:border-bey-steel'}`}
                >
                  自訂內容
                </button>
              </div>

              {newRewardCard.rewardType === 'ITEM' ? (
                appData.rewardItems.length > 0 ? (
                  <div className="relative">
                    <select
                      value={newRewardCard.rewardItemId}
                      onChange={(e) => setNewRewardCard({ ...newRewardCard, rewardItemId: e.target.value })}
                      className="w-full appearance-none rounded-xl border border-bey-steel bg-bey-paper py-2.5 pl-3 pr-10 font-bold text-bey-ink outline-none focus:border-bey-yellow focus:ring-2 focus:ring-bey-yellow/30"
                    >
                      {appData.rewardItems.map((item) => (
                        <option key={item.id} value={item.id}>{item.icon || '🎁'} {item.label}</option>
                      ))}
                    </select>
                    <Icons.ChevronDown size={17} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-bey-dim" />
                  </div>
                ) : (
                  <p className="text-sm font-bold text-bey-red bg-bey-paper rounded-xl p-3 border border-bey-red/20">
                    目前沒有獎勵項目，請先到「獎勵管理」新增，或改用自訂內容。
                  </p>
                )
              ) : (
                <div className="space-y-3">
                  <input
                    type="text"
                    value={newRewardCard.customLabel}
                    onChange={(e) => setNewRewardCard({ ...newRewardCard, customLabel: e.target.value })}
                    className="w-full px-3 py-2.5 border border-bey-steel rounded-xl focus:ring-2 focus:ring-bey-yellow/30 focus:border-bey-yellow outline-none bg-bey-paper text-bey-ink font-bold"
                    placeholder="例如：週末去看電影"
                  />
                  <IconChoiceGrid
                    label="代表圖示"
                    hint="用大方向圖示維持卡片一致"
                    options={REWARD_ICON_OPTIONS}
                    value={newRewardCard.customIcon}
                    onChange={(customIcon) => setNewRewardCard({ ...newRewardCard, customIcon })}
                    tone="pink"
                  />
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <Button onClick={handleIssueRewardCard} className="bg-bey-yellow text-bey-void border-[#A89709] hover:brightness-110 min-w-[11rem]" icon={<Icons.Award size={20} />}>
                頒發獎勵卡
              </Button>
            </div>
          </div>
          </AddFormToggle>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 md:gap-4">
            <CardListColumn title="待兌換" count={activeRewardCards.length} emptyText="目前沒有待兌換的獎勵卡">
              {activeRewardCards.map((card) => (
                <div key={card.id} className="p-3 bg-bey-paper rounded-xl border border-bey-yellow/40 shadow-sm">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-bey-yellow/10 flex items-center justify-center text-2xl flex-shrink-0">
                      {card.rewardIcon || '🎁'}
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="text-sm font-bold px-3 py-0.5 rounded-full bg-bey-blue/10 text-bey-blue">{childNameById(card.childId)}</span>
                      <p className="font-black text-bey-ink mt-1 break-words">{card.rewardLabel}</p>
                      <p className="text-xs font-normal text-bey-dim break-words">🏅 {card.title}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteRewardCard(card.id)}
                      className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl text-bey-dim transition-colors hover:bg-bey-red/10 hover:text-bey-red"
                    >
                      <Icons.Trash2 size={18} />
                    </button>
                  </div>
                </div>
              ))}
            </CardListColumn>
            <CardListColumn title="已兌換（最近 8 筆）" count={redeemedRewardCards.length} emptyText="目前沒有已兌換的獎勵卡">
              {redeemedRewardCards.map((card) => (
                <div key={card.id} className="p-3 bg-bey-paper/60 rounded-xl border border-bey-ink/5">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-bey-deep/50 flex items-center justify-center text-xl flex-shrink-0 grayscale">
                      {card.rewardIcon || '🎁'}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-normal text-bey-dim break-words">{childNameById(card.childId)}｜{card.rewardLabel}</p>
                      <p className="text-xs font-normal text-bey-dim break-words">🏅 {card.title}</p>
                    </div>
                    <span className="text-xs font-bold px-3 py-1 rounded-full bg-bey-cyan/20 text-bey-cyan flex-shrink-0">已兌換</span>
                  </div>
                </div>
              ))}
            </CardListColumn>
          </div>
        </Card>
      )}

      {activeTab === 'stampCards' && (
        <Card title="🏅 集點卡管理" className="bg-bey-yellow/10 border-bey-yellow/40">
          <p className="text-sm font-normal text-bey-dim mb-3">
            由家長手動蓋章的集點卡，<span className="text-bey-yellow">獨立於積分</span>（不加分、不扣分）。集滿即可兌換家長指定的實體禮物。
          </p>

          <AddFormToggle label="建立集點卡" open={addOpen} onToggle={setAddOpen}>
          <div className="space-y-3 mb-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4">
              <ChildRadioGroup
                name="stamp-card-child"
                label="這張集點卡屬於誰？"
                value={newStampCard.childId}
                childrenUsers={childUsers}
                onChange={(childId) => setNewStampCard({ ...newStampCard, childId })}
                accent="orange"
              />
              <div>
                <label className="block text-sm font-bold text-bey-ink mb-2 ml-1">集點卡名稱</label>
                <input
                  type="text"
                  value={newStampCard.title}
                  onChange={(e) => setNewStampCard({ ...newStampCard, title: e.target.value })}
                  className="w-full px-3 py-2.5 border border-bey-steel rounded-xl focus:ring-2 focus:ring-bey-cyan/20 focus:border-bey-cyan outline-none bg-bey-paper text-bey-ink font-bold"
                  placeholder="例如：暑假閱讀集點"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4">
              <div>
                <label className="block text-sm font-bold text-bey-ink mb-2 ml-1">目標章數</label>
                <div className="flex gap-2 items-center">
                  {[5, 10].map((n) => (
                    <button
                      type="button"
                      key={n}
                      onClick={() => setNewStampCard({ ...newStampCard, targetStamps: n })}
                      className={`min-h-11 px-5 py-3 rounded-xl font-black border transition-all ${newStampCard.targetStamps === n ? 'bg-bey-yellow text-bey-void border-bey-yellowDark' : 'bg-bey-paper text-bey-dim border-bey-steel hover:border-bey-steel'}`}
                    >
                      {n} 點
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    value={newStampCard.targetStamps}
                    onChange={(e) => setNewStampCard({ ...newStampCard, targetStamps: Number(e.target.value) })}
                    className="w-24 p-3 border border-bey-steel rounded-xl focus:ring-2 focus:ring-bey-cyan/20 focus:border-bey-cyan outline-none bg-bey-paper text-bey-ink font-bold text-center"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-bold text-bey-ink mb-2 ml-1">集滿禮物</label>
                <input
                  type="text"
                  value={newStampCard.rewardLabel}
                  onChange={(e) => setNewStampCard({ ...newStampCard, rewardLabel: e.target.value })}
                  className="w-full px-3 py-2.5 border border-bey-steel rounded-xl focus:ring-2 focus:ring-bey-cyan/20 focus:border-bey-cyan outline-none bg-bey-paper text-bey-ink font-bold"
                  placeholder="例如：一本新的故事書"
                />
              </div>
            </div>

            <IconChoiceGrid
              label="禮物圖示"
              hint="選擇最接近的禮物類型"
              options={STAMP_ICON_OPTIONS}
              value={newStampCard.rewardIcon}
              onChange={(rewardIcon) => setNewStampCard({ ...newStampCard, rewardIcon })}
              tone="orange"
            />

            <div className="flex justify-end">
              <Button onClick={handleAddStampCard} className="bg-bey-yellow text-bey-void border-bey-yellowDark hover:brightness-105 min-w-[11rem]" icon={<Icons.Plus size={20} />}>
                建立集點卡
              </Button>
            </div>
          </div>
          </AddFormToggle>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 md:gap-4">
            <CardListColumn title="集點中" count={activeStampCards.length} emptyText="目前沒有集點中的卡片">
              {activeStampCards.map((card) => {
                const complete = isStampCardComplete(card);
                const filled = Math.min(card.stamps, card.targetStamps);
                return (
                  <div key={card.id} className={`p-3 rounded-xl border shadow-sm ${complete ? 'bg-bey-yellow/20 border-bey-yellow/40' : 'bg-bey-paper border-bey-ink/5'}`}>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-sm font-bold px-3 py-0.5 rounded-full bg-bey-blue/10 text-bey-blue">{childNameById(card.childId)}</span>
                      <button
                        type="button"
                        onClick={() => handleDeleteStampCard(card.id)}
                        className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl text-bey-dim transition-colors hover:bg-bey-red/10 hover:text-bey-red"
                      >
                        <Icons.Trash2 size={16} />
                      </button>
                    </div>
                    <p className="font-black text-bey-ink leading-tight">{card.title}</p>
                    <p className="text-xs font-normal text-bey-dim mb-3">禮物：{card.rewardIcon || '🎁'} {card.rewardLabel}</p>

                    <div className="flex flex-wrap gap-1.5 mb-3">
                      {Array.from({ length: card.targetStamps }).map((_, idx) => (
                        <span
                          key={idx}
                          className={`w-7 h-7 rounded-full flex items-center justify-center text-sm border ${idx < filled ? 'bg-bey-yellow text-bey-void border-bey-yellowDark' : 'bg-bey-paper text-bey-dim border-bey-steel'}`}
                        >
                          {idx < filled ? '★' : '☆'}
                        </span>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold px-3 py-1.5 rounded-full bg-bey-deep text-bey-dim">{filled}/{card.targetStamps}</span>
                      <Button size="sm" variant="outline" className="min-w-11" onClick={() => handleAdjustStamp(card, -1)} disabled={card.stamps <= 0}>
                        −1
                      </Button>
                      <Button size="sm" variant="secondary" className="min-w-11" onClick={() => handleAdjustStamp(card, 1)} disabled={card.stamps >= card.targetStamps}>
                        蓋章 +1
                      </Button>
                      {complete && (
                        <Button size="sm" className="bg-bey-yellow text-bey-void border-bey-yellowDark hover:brightness-105" onClick={() => handleRedeemStampCard(card)} icon={<Icons.Gift size={16} />}>
                          兌換禮物
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </CardListColumn>
            <CardListColumn title="已兌換（最近 8 筆）" count={redeemedStampCards.length} emptyText="目前沒有已兌換的集點卡">
              {redeemedStampCards.map((card) => (
                <div key={card.id} className="p-3 bg-bey-paper/60 rounded-xl border border-bey-ink/5">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-bey-deep/50 flex items-center justify-center text-xl flex-shrink-0 grayscale">
                      {card.rewardIcon || '🎁'}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-normal text-bey-dim break-words">{childNameById(card.childId)}｜{card.title}</p>
                      <p className="text-xs font-normal text-bey-dim break-words">禮物：{card.rewardLabel}</p>
                    </div>
                    <span className="text-xs font-bold px-3 py-1 rounded-full bg-bey-cyan/20 text-bey-cyan flex-shrink-0">已兌換</span>
                  </div>
                </div>
              ))}
            </CardListColumn>
          </div>
        </Card>
      )}

      </div>

      {/* 共用確認視窗 */}
      <ConfirmationModal
        isOpen={modalConfig.isOpen}
        onClose={closeModal}
        onConfirm={modalConfig.onConfirm}
        title={modalConfig.title}
        message={modalConfig.message}
        isAlert={modalConfig.isAlert}
        variant={modalConfig.variant}
      />

    </div>
  );
};

const ChildRadioGroup: React.FC<{
  name: string;
  label: string;
  value: string;
  childrenUsers: User[];
  onChange: (childId: string) => void;
  accent: 'yellow' | 'pink' | 'orange';
}> = ({ name, label, value, childrenUsers, onChange, accent }) => {
  const selectedClass = {
    yellow: 'border-bey-yellow bg-bey-yellow/35 text-bey-ink',
    pink: 'border-bey-yellow bg-bey-yellow/10 text-bey-ink',
    orange: 'border-bey-yellow bg-bey-yellow/10 text-bey-ink',
  }[accent];

  return (
    <fieldset>
      <legend className="mb-1.5 ml-1 text-xs font-bold text-bey-ink">{label}</legend>
      <div className={`grid gap-2 ${childrenUsers.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {childrenUsers.map((child) => {
          const selected = child.id === value;
          return (
            <label
              key={child.id}
              className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 transition-colors ${
                selected ? selectedClass : 'border-bey-steel bg-bey-paper text-bey-dim hover:border-bey-ink/25'
              }`}
            >
              <input
                type="radio"
                name={name}
                value={child.id}
                checked={selected}
                onChange={() => onChange(child.id)}
                className="sr-only"
              />
              <span className="text-xl" aria-hidden="true">{child.avatar}</span>
              <span className="min-w-0 flex-1 truncate text-sm font-bold">{child.name}</span>
              <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${selected ? 'border-current' : 'border-bey-ink/20'}`}>
                {selected && <span className="h-2 w-2 rounded-full bg-current" />}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
};

const IconChoiceGrid: React.FC<{
  label: string;
  hint: string;
  options: readonly { readonly icon: string; readonly label: string }[];
  value: string;
  onChange: (icon: string) => void;
  tone: 'green' | 'red' | 'purple' | 'pink' | 'orange';
}> = ({ label, hint, options, value, onChange, tone }) => {
  const selectedClass = {
    green: 'border-bey-cyan bg-bey-cyan/15 text-bey-cyan',
    red: 'border-bey-red bg-bey-red/10 text-bey-red',
    purple: 'border-bey-yellow bg-bey-yellow/10 text-bey-yellow',
    pink: 'border-bey-yellow bg-bey-yellow/10 text-bey-yellow',
    orange: 'border-bey-yellow bg-bey-yellow/25 text-bey-yellow',
  }[tone];

  return (
    <fieldset className="mt-3">
      <div className="mb-1.5 flex items-baseline justify-between gap-2 px-1">
        <legend className="text-xs font-bold text-bey-ink">{label}</legend>
        <span className="text-xs font-normal text-bey-dim">{hint}</span>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {options.map((option) => {
          const selected = value === option.icon;
          return (
            <button
              type="button"
              key={option.icon}
              aria-pressed={selected}
              onClick={() => onChange(option.icon)}
              className={`flex min-h-12 flex-col items-center justify-center rounded-xl border px-1 py-1.5 transition-colors ${
                selected ? selectedClass : 'border-bey-steel bg-bey-paper/80 text-bey-dim hover:border-bey-ink/25'
              }`}
            >
              <span className="text-xl leading-none" aria-hidden="true">{option.icon}</span>
              <span className="mt-1 text-xs font-bold leading-none">{option.label}</span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
};

// --- 通用列表列元件 (用於設定頁面) ---
/** 新增表單的開關：收起時只是一顆按鈕，清單就在它下面 */
const AddFormToggle: React.FC<{
  label: string;
  open: boolean;
  onToggle: (open: boolean) => void;
  /** 內容自己就是一張卡片時不要再包外框 */
  bare?: boolean;
  children: React.ReactNode;
}> = ({ label, open, onToggle, bare = false, children }) => {
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => onToggle(true)}
        aria-expanded={false}
        className="mb-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-bey-steel bg-bey-paper/60 px-3 text-sm font-bold text-bey-ink transition-colors hover:border-bey-cyan hover:text-bey-cyan focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bey-cyan"
      >
        <Icons.Plus size={18} aria-hidden="true" />
        {label}
      </button>
    );
  }
  return (
    <div className={bare ? 'mb-4' : 'mb-4 rounded-xl border border-bey-steel bg-bey-deep/30 p-3'}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-sm font-bold text-bey-ink">{label}</span>
        <button
          type="button"
          onClick={() => onToggle(false)}
          aria-expanded={true}
          className="flex min-h-11 items-center gap-1 rounded-lg px-3 text-xs font-bold text-bey-dim transition-colors hover:bg-bey-paper hover:text-bey-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bey-cyan"
        >
          <Icons.X size={14} aria-hidden="true" />
          收起
        </button>
      </div>
      {children}
    </div>
  );
};

/**
 * 評分項目／獎勵項目的一列，可以就地編輯名稱、分數（評分項目還有分類）。
 * 以前只能刪掉重建，改個分數就得把圖示、分類重選一次。
 */
const EditableItemRow: React.FC<{
  label: string;
  points: number;
  icon?: string;
  kind: 'positive' | 'negative' | 'reward';
  category?: ScoreCategory;
  onSave: (label: string, points: number, category?: ScoreCategory) => void;
  onDelete: () => void;
}> = ({ label, points, icon, kind, category, onSave, onDelete }) => {
  const [editing, setEditing] = useState(false);
  const [draftLabel, setDraftLabel] = useState(label);
  const [draftPoints, setDraftPoints] = useState(String(points));
  const [draftCategory, setDraftCategory] = useState<ScoreCategory | undefined>(category);

  const startEdit = () => {
    setDraftLabel(label);
    setDraftPoints(String(points));
    setDraftCategory(category);
    setEditing(true);
  };
  const parsedPoints = parseInt(draftPoints, 10);
  const canSave = draftLabel.trim().length > 0 && parsedPoints > 0;
  const save = () => {
    if (!canSave) return;
    onSave(draftLabel.trim(), parsedPoints, draftCategory);
    setEditing(false);
  };

  const pointsChip = kind === 'positive'
    ? { text: `+${points}`, className: 'bg-bey-lime/20 text-bey-lime' }
    : kind === 'negative'
      ? { text: `-${points}`, className: 'bg-bey-red/20 text-bey-red' }
      : { text: `${points} pt`, className: 'bg-bey-yellow text-bey-void' };

  if (editing) {
    return (
      <div className="rounded-xl border border-bey-cyan bg-bey-paper p-3">
        <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] gap-2">
          <label className="min-w-0">
            <span className="mb-1 block text-xs font-medium text-bey-dim">名稱</span>
            <input
              type="text"
              value={draftLabel}
              onChange={(e) => setDraftLabel(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEditing(false); }}
              autoFocus
              className="w-full rounded-lg border border-bey-steel bg-bey-deep px-3 py-2 text-sm font-bold text-bey-ink outline-none focus:border-bey-cyan"
            />
          </label>
          <label>
            <span className="mb-1 block text-xs font-medium text-bey-dim">{kind === 'reward' ? '兌換點數' : '分數'}</span>
            <input
              type="number"
              min={1}
              inputMode="numeric"
              value={draftPoints}
              onChange={(e) => setDraftPoints(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEditing(false); }}
              className="w-full rounded-lg border border-bey-steel bg-bey-deep px-2 py-2 text-center text-sm font-bold tabular-nums text-bey-ink outline-none focus:border-bey-cyan"
            />
          </label>
        </div>
        {category !== undefined && (
          <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="分類">
            {SCORE_CATEGORY_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setDraftCategory(option.value)}
                aria-pressed={draftCategory === option.value}
                className={`min-h-11 rounded-full border px-4 text-xs font-bold transition-colors ${
                  draftCategory === option.value ? 'border-bey-cyan bg-bey-cyan text-bey-void' : 'border-bey-steel bg-bey-deep text-bey-dim hover:text-bey-ink'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        )}
        <div className="mt-3 flex gap-2">
          <Button size="sm" variant="ghost" className="flex-1" onClick={() => setEditing(false)}>取消</Button>
          <Button size="sm" variant="primary" className="flex-[2]" onClick={save} disabled={!canSave} icon={<Icons.Check size={16} />}>儲存</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 rounded-xl border border-bey-steel bg-bey-paper p-2 pl-3">
      <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-bey-deep text-xl" aria-hidden="true">
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-bold text-bey-ink">{label}</div>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${pointsChip.className}`}>{pointsChip.text}</span>
          {category !== undefined && (
            <span className={`inline-block rounded-full border px-2 py-0.5 text-xs font-bold ${getScoreCategoryChipClassName(category)}`}>
              {getScoreCategoryLabel(category)}
            </span>
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={startEdit}
        aria-label={`編輯 ${label}`}
        className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg text-bey-dim transition-colors hover:bg-bey-cyan/10 hover:text-bey-cyan focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bey-cyan"
      >
        <Icons.Pencil size={16} />
      </button>
      <button
        type="button"
        onClick={onDelete}
        aria-label={`刪除 ${label}`}
        className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg text-bey-dim transition-colors hover:bg-bey-red/10 hover:text-bey-red focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bey-red"
      >
        <Icons.Trash2 size={16} />
      </button>
    </div>
  );
};

const CardListColumn: React.FC<{
  title: string;
  count: number;
  emptyText: string;
  children?: React.ReactNode;
}> = ({ title, count, emptyText, children }) => (
  <div className="space-y-2">
    <div className="bg-bey-paper/70 p-3 rounded-xl">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-black text-bey-ink text-base">{title}</h3>
        <span className="text-xs font-bold text-bey-dim bg-bey-deep px-3 py-1 rounded-full">{count} 筆</span>
      </div>
    </div>

    <div className="space-y-2">
      {count === 0 ? (
        <div className="text-center py-6 rounded-xl border border-dashed border-bey-steel bg-bey-paper/50 text-bey-dim text-sm font-bold">
          {emptyText}
        </div>
      ) : (
        children
      )}
    </div>
  </div>
);

interface GoalSectionProps {
  title: string;
  goals: GoalReward[];
  users: User[];
  appData: AppState;
  emptyText: string;
  actionRenderer?: (goal: GoalReward) => React.ReactNode;
}

const GoalSection: React.FC<GoalSectionProps> = ({ title, goals, users, appData, emptyText, actionRenderer }) => (
  <div className="space-y-2">
    <div className="bg-bey-paper/70 p-3 rounded-xl">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-black text-bey-ink text-base">{title}</h3>
        <span className="text-xs font-bold text-bey-dim bg-bey-deep px-3 py-1 rounded-full">{goals.length} 筆</span>
      </div>
    </div>

    <div className="space-y-2">
      {goals.map((goal) => {
        const child = users.find((user) => user.id === goal.childId);
        const linkedCardCount = appData.discountCards.filter((card) => card.goalId === goal.id).length;

        return (
          <div key={goal.id} className="p-3 bg-bey-paper rounded-xl border border-bey-ink/5">
            <div className="flex flex-wrap items-center gap-1.5 mb-2">
              <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-bey-blue/10 text-bey-blue">
                {child?.name ?? '未指定孩子'}
              </span>
              <span className="rounded-full bg-bey-yellow/20 px-2 py-0.5 text-xs font-bold text-bey-yellow">
                {getGoalRewardStatusLabel(goal.status)}
              </span>
              {linkedCardCount > 0 && (
                <span className="rounded-full bg-bey-yellow/10 px-2 py-0.5 text-xs font-bold text-bey-yellow">
                  已發 5 折卡
                </span>
              )}
            </div>

            <p className="font-bold text-bey-ink text-sm leading-snug">{goal.targetText}</p>
            <p className="text-xs font-normal text-bey-dim mt-1">{formatGoalDateRange(goal)}</p>

            {goal.resolvedByName && (
              <p className="text-xs font-normal text-bey-dim mt-2">
                判定者：{goal.resolvedByName}
              </p>
            )}

            {actionRenderer && (
              <div className="flex flex-wrap gap-1.5 mt-2.5">
                {actionRenderer(goal)}
              </div>
            )}
          </div>
        );
      })}

      {goals.length === 0 && (
        <div className="text-center py-6 rounded-xl border border-dashed border-bey-steel bg-bey-paper/50 text-bey-dim text-sm font-bold">
          {emptyText}
        </div>
      )}
    </div>
  </div>
);
