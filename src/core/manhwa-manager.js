/**
 * Core Manhwa Management Logic
 * Shared between extension and website
 * 
 * Note: This file uses ES modules. For use in extension, it should be bundled or
 * the extension should be updated to support ES modules in manifest v3.
 */

const DEFAULT_MANHWA_LIST = [];
const MAX_REASONABLE_CHAPTER = 5000;

function validateLastReadChapter(lastReadChapter) {
  if (typeof lastReadChapter !== 'number' || isNaN(lastReadChapter)) {
    return 0;
  }
  
  if (lastReadChapter >= MAX_REASONABLE_CHAPTER) {
    const now = Date.now();
    const nowSeconds = Math.floor(now / 1000);
    
    if ((lastReadChapter >= 1000000000 && lastReadChapter <= nowSeconds + 1576800000) ||
        (lastReadChapter >= 1000000000000 && lastReadChapter <= now + 1576800000000)) {
      console.warn(`[MANHWA_MANAGER] Detected timestamp-like value ${lastReadChapter} in lastReadChapter. Resetting to 0.`);
      return 0;
    }
  }
  
  return Math.max(0, lastReadChapter);
}

function validateManhwaList(manhwaList) {
  if (!Array.isArray(manhwaList)) {
    return [];
  }
  
  let fixedCount = 0;
  const cleanedList = manhwaList.map(item => {
    const originalLastRead = item.lastReadChapter;
    const fixedLastRead = validateLastReadChapter(originalLastRead);
    
    if (originalLastRead !== fixedLastRead) {
      fixedCount++;
      console.warn(`[MANHWA_MANAGER] Fixed lastReadChapter for "${item.title || item.id}": ${originalLastRead} -> ${fixedLastRead}`);
    }
    
    return {
      ...item,
      lastReadChapter: fixedLastRead
    };
  });
  
  if (fixedCount > 0) {
    console.log(`[MANHWA_MANAGER] Validated manhwa list: fixed ${fixedCount} series with invalid lastReadChapter values.`);
  }
  
  return cleanedList;
}

export class ManhwaManager {
  constructor(storage) {
    // storage should be an instance of StorageAPI
    this.storage = storage;
  }

  async getManhwaList() {
    try {
      let data = await this.storage.get('manhwaList');
      
      if (data && data.manhwaList) {
        const validatedList = validateManhwaList(data.manhwaList);
        
        let needsSave = false;
        for (let i = 0; i < validatedList.length; i++) {
          if (validatedList[i].lastReadChapter !== data.manhwaList[i].lastReadChapter) {
            needsSave = true;
            break;
          }
        }
        if (needsSave) {
          await this.saveManhwaList(validatedList);
        }
        return validatedList;
      } else {
        await this.storage.set({ manhwaList: DEFAULT_MANHWA_LIST });
        return DEFAULT_MANHWA_LIST;
      }
    } catch (error) {
      console.error('[MANHWA_MANAGER] Error getting manhwa list:', error);
      return DEFAULT_MANHWA_LIST;
    }
  }

  async saveManhwaList(list) {
    try {
      const validatedList = validateManhwaList(list);
      await this.storage.set({ manhwaList: validatedList });
    } catch (error) {
      console.error('[MANHWA_MANAGER] Error saving manhwa list:', error);
      throw error;
    }
  }

  async addManhwa(manhwaData) {
    const list = await this.getManhwaList();
    const newManhwa = {
      id: Date.now().toString(),
      ...manhwaData,
      lastReadChapter: validateLastReadChapter(manhwaData.lastReadChapter || 0)
    };
    list.push(newManhwa);
    await this.saveManhwaList(list);
    return newManhwa;
  }

  async updateManhwa(id, updates) {
    const list = await this.getManhwaList();
    const index = list.findIndex(m => m.id === id);
    if (index === -1) {
      throw new Error(`Manhwa with id ${id} not found`);
    }
    
    if (updates.lastReadChapter !== undefined) {
      updates.lastReadChapter = validateLastReadChapter(updates.lastReadChapter);
    }
    
    list[index] = { ...list[index], ...updates };
    await this.saveManhwaList(list);
    return list[index];
  }

  async deleteManhwa(id) {
    const list = await this.getManhwaList();
    const filtered = list.filter(m => m.id !== id);
    await this.saveManhwaList(filtered);
    return filtered;
  }

  async exportData() {
    const data = await this.storage.get(['manhwaList', 'lastCheckStats', 'groupedCheckResults', 'newChapterUpdates']);
    return {
      exportDate: new Date().toISOString(),
      version: '1.0',
      data: {
        manhwaList: data.manhwaList || [],
        lastCheckStats: data.lastCheckStats || null,
        groupedCheckResults: data.groupedCheckResults || null,
        newChapterUpdates: data.newChapterUpdates || []
      }
    };
  }

  async importData(importedData) {
    if (!importedData.data) {
      throw new Error('Invalid import data format');
    }
    
    const { data } = importedData;
    
    if (data.manhwaList) {
      const validatedList = validateManhwaList(data.manhwaList);
      await this.storage.set({ manhwaList: validatedList });
    }
    
    if (data.lastCheckStats) {
      await this.storage.set({ lastCheckStats: data.lastCheckStats });
    }
    
    if (data.groupedCheckResults) {
      await this.storage.set({ groupedCheckResults: data.groupedCheckResults });
    }
    
    if (data.newChapterUpdates) {
      await this.storage.set({ newChapterUpdates: data.newChapterUpdates });
    }
    
    return true;
  }
}

// Export for CommonJS compatibility
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { ManhwaManager, validateLastReadChapter, validateManhwaList };
}
