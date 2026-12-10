(function () {
  const DEFAULT_COOLDOWN_MS = 1800;
  const lastTriggerMap = new Map();

  function clearGuardStorage() {
    const pattern = /(guard|defense|escalate|lock|rate|block|spam)/i;
    let removed = 0;

    for (const store of [window.localStorage, window.sessionStorage]) {
      if (!store) continue;
      const keys = [];
      for (let i = 0; i < store.length; i += 1) {
        const key = store.key(i);
        if (key && pattern.test(key)) {
          keys.push(key);
        }
      }
      keys.forEach((key) => {
        store.removeItem(key);
        removed += 1;
      });
    }
    return removed;
  }

  function canRunAction(actionName, cooldownMs = DEFAULT_COOLDOWN_MS) {
    const actionKey = String(actionName || "default").trim();
    const now = Date.now();
    const lastTime = lastTriggerMap.get(actionKey) || 0;

    if (now - lastTime < cooldownMs) {
      return {
        allowed: false,
        remainingMs: cooldownMs - (now - lastTime),
        action: actionKey,
      };
    }

    lastTriggerMap.set(actionKey, now);
    return {
      allowed: true,
      remainingMs: 0,
      action: actionKey,
    };
  }

  function resetProductionGuard() {
    const removedKeys = clearGuardStorage();
    lastTriggerMap.clear();

    window.DEFENSE_GUARD_LEVEL = 0;
    window.ESCALATE_LEVEL = 0;
    window.IS_GUARD_BLOCKED = false;

    if (window.DefenseGuard && typeof window.DefenseGuard.reset === "function") {
      window.DefenseGuard.reset();
    }

    const payload = {
      ok: true,
      level: 0,
      removedKeys,
      at: new Date().toISOString(),
    };

    window.dispatchEvent(new CustomEvent("joy:guard-reset", { detail: payload }));
    return payload;
  }

  async function runGuardedAction(actionName, fn, cooldownMs = DEFAULT_COOLDOWN_MS) {
    resetProductionGuard();
    const check = canRunAction(actionName, cooldownMs);
    if (!check.allowed) {
      return {
        ok: false,
        reason: "COOLDOWN_ACTIVE",
        remainingMs: check.remainingMs,
      };
    }
    if (typeof fn === "function") {
      return await fn();
    }
    return { ok: true };
  }

  window.JoyGuardRecovery = {
    reset: resetProductionGuard,
    canRun: canRunAction,
    clearStorage: clearGuardStorage,
    run: runGuardedAction,
  };

  resetProductionGuard();
})();
