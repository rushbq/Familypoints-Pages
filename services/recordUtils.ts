import { AppState, RewardCardStatus, ScoreRecord, UserRole } from '../types';
import { CARRYOVER_ITEM_ID } from './familyUtils';

/** 結轉紀錄是三個月前紀錄的總和，刪掉會讓分數整個跑掉，不開放刪除 */
export const canDeleteRecord = (record: ScoreRecord): boolean => record.itemId !== CARRYOVER_ITEM_ID;

/** 這筆紀錄當初有沒有餵給花園陽光與陀螺鋼料（和 App.tsx handleAddRecord 的條件一致） */
const fedCounters = (state: AppState, record: ScoreRecord): boolean => {
  if (record.pointsChange <= 0) return false;
  const creator = state.users.find((user) => user.id === record.createdById);
  return creator?.role === UserRole.PARENT;
};

/**
 * 刪除一筆加扣分紀錄（純函式，可重套）。
 *
 * - 分數是紀錄的總和，紀錄拿掉分數就回來了。
 * - 當初餵給花園／工房的點數一起扣回；但已經澆過水、鍛造過的部分收不回來，
 *   所以最多扣到「已使用」的那條線為止，不會讓計數變成負的。
 * - 兌換用掉的 5 折卡、兌換掉的獎勵卡跟著還原，否則刪了紀錄卡片卻不見了。
 */
export const deleteScoreRecord = (state: AppState, recordId: string): AppState => {
  const record = state.records.find((item) => item.id === recordId);
  if (!record || !canDeleteRecord(record)) return state;

  let { familyGarden, beyForge } = state;
  if (fedCounters(state, record)) {
    const points = record.pointsChange;
    familyGarden = {
      ...familyGarden,
      childProgress: familyGarden.childProgress.map((progress) => {
        if (progress.childId !== record.childId) return progress;
        const floor = progress.usedWaterings * familyGarden.pointsPerWatering;
        return { ...progress, earnedPositivePoints: Math.max(floor, progress.earnedPositivePoints - points) };
      }),
    };
    beyForge = {
      ...beyForge,
      childProgress: beyForge.childProgress.map((progress) => (progress.childId === record.childId
        ? { ...progress, earnedScrap: Math.max(progress.usedScrap, progress.earnedScrap - points) }
        : progress)),
    };
  }

  return {
    ...state,
    records: state.records.filter((item) => item.id !== recordId),
    familyGarden,
    beyForge,
    discountCards: state.discountCards.map((card) => (card.usedOnRecordId === recordId
      ? { ...card, usedAt: null, usedById: null, usedByName: null, usedOnRecordId: null }
      : card)),
    rewardCards: state.rewardCards.map((card) => (card.redeemedRecordId === recordId
      ? { ...card, status: RewardCardStatus.ACTIVE, redeemedAt: null, redeemedById: null, redeemedByName: null, redeemedRecordId: null }
      : card)),
  };
};
