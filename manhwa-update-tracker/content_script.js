(function() {
  function log(...args) {
    console.log("[MANHWA_CONTENT]", ...args);
  }

  function extractChapterNumber(text) {
    if (!text || typeof text !== 'string') return null;
    
    // Balanced patterns - strict but not too restrictive
    const patterns = [
      {
        name: "KeywordPattern",
        regex: /(?:\bchapter|\bch\.?|\bepisode|\bep\.?)[\s\-\/_]*(\d+(?:\.\d+)?)/i
      },
      {
        name: "URLChapterPattern", 
        regex: /\/chapter[-_](\d+(?:\.\d+)?)/i  // Specifically for URLs like /chapter-32
      },
      {
        name: "LooseNumberPattern",
        regex: /(\d+(?:\.\d+)?)/  // Any number, but we'll filter by reasonable range
      }
    ];

    for (const p of patterns) {
      const match = text.match(p.regex);
      if (match && match[1]) {
        const num = parseFloat(match[1]);
        
        // Strict filtering
        if (isNaN(num) || num < 0 || num > 5000) continue;
        
        // Reject obvious noise for non-keyword patterns
        if (p.name !== "KeywordPattern" && p.name !== "URLChapterPattern") {
          // Reject years, common IDs, view counts
          if (num >= 1900 && num <= 2100) continue;  // Years
          if (num > 300 && p.name === "LooseNumberPattern") continue;  // Likely view counts/IDs
        }
        
        log(`[extractChapterNumber] Found ${p.name}: ${num} from "${text}"`);
        return { value: num, type: p.name };
      }
    }
    return null;
  }
  
  function findBestChapterNumber(chapterObjects) {
    if (!chapterObjects || chapterObjects.length === 0) return null;
    
    // Heavily prioritize keyword and URL patterns
    const keywordNumbers = chapterObjects
      .filter(o => o.type === 'KeywordPattern' || o.type === 'URLChapterPattern')
      .map(o => o.value);
    
    const looseNumbers = chapterObjects
      .filter(o => o.type === 'LooseNumberPattern')
      .map(o => o.value);
    
    // If we have keyword/URL patterns, use only those
    if (keywordNumbers.length > 0) {
      const sorted = [...new Set(keywordNumbers)].sort((a, b) => b - a);
      log("[findBestChapterNumber] Using keyword/URL numbers:", sorted);
      return findSequenceMax(sorted);
    }
    
    // Fallback to loose numbers but be conservative
    if (looseNumbers.length > 0) {
      const filtered = looseNumbers.filter(n => n <= 300); // Conservative limit
      if (filtered.length > 0) {
        const sorted = [...new Set(filtered)].sort((a, b) => b - a);
        log("[findBestChapterNumber] Using filtered loose numbers:", sorted);
        return findSequenceMax(sorted);
      }
    }
    
    log("[findBestChapterNumber] No valid numbers found");
    return null;
  }
  
  function findSequenceMax(numbers) {
    if (numbers.length === 0) return null;
    if (numbers.length === 1) return numbers[0];
    
    // Look for sequential patterns
    for (let i = 0; i < numbers.length; i++) {
      const current = numbers[i];
      const hasN1 = numbers.some(n => Math.floor(n) === Math.floor(current) - 1);
      const hasN2 = numbers.some(n => Math.floor(n) === Math.floor(current) - 2);
      
      if (hasN1 && hasN2) {
        log(`[findSequenceMax] Found sequence ending at ${current}`);
        return current;
      }
    }
    
    // Look for N-1 pattern
    for (let i = 0; i < numbers.length; i++) {
      const current = numbers[i];
      const hasN1 = numbers.some(n => Math.floor(n) === Math.floor(current) - 1);
      
      if (hasN1) {
        log(`[findSequenceMax] Found N-1 pattern ending at ${current}`);
        return current;
      }
    }
    
    // If numbers are small (likely new series), return max
    if (numbers.every(n => n <= 5)) {
      log(`[findSequenceMax] Small numbers (new series), returning max: ${numbers[0]}`);
      return numbers[0];
    }
    
    log("[findSequenceMax] No sequence found, no result");
    return null;
  }

  function parseChapterFromDOM(config) {
    log("parseChapterFromDOM called with selector:", config.selector);
    log("Current page URL:", window.location.href);
    log("Page title:", document.title);
    
    // Try CSS selector first with much more targeted approach
    if (config.selector && config.selector.trim() !== "") {
      try {
        const elements = document.querySelectorAll(config.selector);
        log(`Found ${elements.length} elements with selector '${config.selector}'`);
        
        if (elements.length > 0) {
          let chapterObjects = [];
          
          elements.forEach((element, index) => {
            // Limit processing to avoid noise
            if (index > 50) return;
            
            // Debug: log first few elements
            if (index < 5) {
              log(`Element ${index}:`, {
                tagName: element.tagName,
                href: element.getAttribute('href'),
                text: element.textContent?.trim()?.substring(0, 100)
              });
            }
            
            // Check href first (most reliable for chapter links)
            if (element.tagName === 'A' && element.hasAttribute('href')) {
              const href = element.getAttribute('href');
              const hrefObj = extractChapterNumber(href);
              if (hrefObj) {
                chapterObjects.push(hrefObj);
                log(`Found chapter from href: ${hrefObj.value} (${hrefObj.type})`);
              }
            }
            
            // Check text content but be more selective
            const text = element.textContent?.trim();
            if (text && text.length > 0 && text.length < 100) {
              const textObj = extractChapterNumber(text);
              if (textObj) {
                chapterObjects.push(textObj);
                log(`Found chapter from text: ${textObj.value} (${textObj.type})`);
              }
            }
          });
          
          log(`Selector found ${chapterObjects.length} chapter objects`);
          if (chapterObjects.length > 0) {
            const result = findBestChapterNumber(chapterObjects);
            if (result !== null) {
              log(`Selector result: ${result}`);
              return result;
            }
          }
        }
      } catch (e) {
        log("Selector error:", e.message);
      }
    }
    
    log("Selector failed, trying fallback scan");
    
    // Fallback: much more targeted scan
    const chapterLinks = document.querySelectorAll('a[href*="chapter"], a[href*="ch-"], a[title*="chapter"], a[title*="Chapter"]');
    log(`Fallback found ${chapterLinks.length} potential chapter links`);
    
    let fallbackObjects = [];
    chapterLinks.forEach((link, index) => {
      if (index > 30) return; // Limit to avoid noise
      
      const href = link.getAttribute('href');
      const title = link.getAttribute('title');
      const text = link.textContent?.trim();
      
      [href, title, text].forEach(str => {
        if (str) {
          const obj = extractChapterNumber(str);
          if (obj) fallbackObjects.push(obj);
        }
      });
    });
    
    log(`Fallback found ${fallbackObjects.length} chapter objects`);
    return findBestChapterNumber(fallbackObjects);
  }

  // Message listener
  browser.runtime.onMessage.addListener((request, sender, sendResponse) => {
    log("Message received:", JSON.stringify(request));
    
    if (request.command === "parseManhwaPageInTab") {
      setTimeout(() => {
        try {
          const chapter = parseChapterFromDOM({ selector: request.selector });
          log("Parsing complete, found chapter:", chapter);
          sendResponse({ 
            chapter: chapter, 
            source: "content_script_manhwa_parser", 
            url: window.location.href 
          });
        } catch (e) {
          log("Error during parsing:", e.message);
          sendResponse({ 
            chapter: null, 
            error: e.message, 
            source: "content_script_manhwa_parser", 
            url: window.location.href 
          });
        } finally {
          if (request.tabToParseId) {
            browser.runtime.sendMessage({ 
              command: "closeSelf", 
              tabId: request.tabToParseId 
            });
          }
        }
      }, 500);
      
      return true; // Keep message channel open
    }
    
    return false;
  });

  log("Manhwa Checker content script (v3-FIXED) loaded");
})();
