/* Pure deterministic calculation engine for SPV Closing & LP Drop-Off Simulator.
 * Computes closing timing from deal/LP complexity (or user's last close),
 * soft-commit buffer math, Odin published UK Bare Trust fees, Closing Runbook,
 * and Excel/Google Sheets CSV tracker with live formulas.
 */

(function (globalScope) {
  "use strict";

  const PRESETS = {
    uk_operator: {
      targetRaiseGbp: 200000,
      founderDeadlineDays: 14,
      committedLps: 14,
      currencyMix: "GBP_ONLY",
      dropOffPct: 25,
      workflowMode: "manual",
      lpProfile: "individuals",
      dealType: "standard_primary",
      lastCloseDays: "",
      altQuoteGbp: "",
      feePayer: "lps_pro_rata",
    },
    cross_border: {
      targetRaiseGbp: 350000,
      founderDeadlineDays: 12,
      committedLps: 22,
      currencyMix: "GBP_EUR_USD",
      dropOffPct: 35,
      workflowMode: "manual",
      lpProfile: "entities_mixed",
      dealType: "standard_primary",
      lastCloseDays: "",
      altQuoteGbp: "",
      feePayer: "lps_pro_rata",
    },
    repeat_solo_gp: {
      targetRaiseGbp: 500000,
      founderDeadlineDays: 10,
      committedLps: 25,
      currencyMix: "GBP_EUR",
      dropOffPct: 25,
      workflowMode: "platform",
      lpProfile: "individuals",
      dealType: "standard_primary",
      lastCloseDays: "",
      altQuoteGbp: "",
      feePayer: "syndicate_lead",
    },
  };

  function clamp(num, min, max) {
    return Math.min(Math.max(Number(num) || 0, min), max);
  }

  function defaultTimingFor(workflowMode, currencyMix, committedLps, lpProfile, dealType) {
    const lpExtraManual = Math.floor(Math.max(0, committedLps - 5) / 6);
    const lpExtraPlat = Math.floor(Math.max(0, committedLps - 5) / 14);
    const fxDays =
      currencyMix === "GBP_EUR_USD" ? 4 : currencyMix === "GBP_EUR" ? 3 : 2;
    const isEntities = lpProfile === "entities_mixed";
    const isSecondary = dealType === "secondary_complex";

    if (workflowMode === "platform") {
      return {
        setupDays: 1 + (isSecondary ? 2 : 0),
        kycDays: 3 + lpExtraPlat + (isEntities ? 1 : 0),
        wireDays: fxDays,
        overlapDays: 1,
      };
    }

    return {
      setupDays: 7 + (isSecondary ? 3 : 0),
      kycDays: 5 + lpExtraManual + (isEntities ? 3 : 0),
      wireDays: fxDays + 1,
      overlapDays: 3,
    };
  }

  function computeRunbookMilestones(totalDays, deadlineDays) {
    const overrunDays = Math.max(0, totalDays - deadlineDays);
    const planEndDay =
      overrunDays > 0 ? deadlineDays : Math.min(deadlineDays, Math.max(5, totalDays));

    let s1End, wireCutoffDay, s2Start, kycDueDay, s4Start;
    if (planEndDay <= 6) {
      s1End = 1;
      wireCutoffDay = 4;
      s2Start = 2;
      kycDueDay = 3;
      s4Start = 5;
    } else if (planEndDay <= 10) {
      s1End = planEndDay <= 8 ? 1 : 2;
      wireCutoffDay = planEndDay - 2;
      s2Start = s1End + 1;
      kycDueDay = wireCutoffDay - 1;
      s4Start = wireCutoffDay + 1;
    } else {
      s1End = 2;
      wireCutoffDay = planEndDay - 3;
      s2Start = 3;
      kycDueDay = wireCutoffDay - 1;
      s4Start = wireCutoffDay + 1;
    }

    return {
      overrunDays,
      planEndDay,
      s1End,
      s2Start,
      kycDueDay,
      wireCutoffDay,
      s4Start,
    };
  }

  function calculateScenario(inputs) {
    const targetRaiseGbp = clamp(inputs.targetRaiseGbp, 50000, 1000000);
    const founderDeadlineDays = clamp(inputs.founderDeadlineDays, 7, 30);
    const committedLps = clamp(inputs.committedLps, 5, 45);
    const dropOffPct = clamp(inputs.dropOffPct, 10, 45);
    const currencyMix = inputs.currencyMix || "GBP_ONLY";
    const workflowMode = inputs.workflowMode === "platform" ? "platform" : "manual";
    const lpProfile =
      inputs.lpProfile === "entities_mixed" ? "entities_mixed" : "individuals";
    const dealType =
      inputs.dealType === "secondary_complex" ? "secondary_complex" : "standard_primary";

    // Soft-commit attrition math (rounded to £1k to avoid false precision)
    const survivalRatio = 1 - dropOffPct / 100;
    const requiredSoftCommitsGbp =
      Math.round(targetRaiseGbp / survivalRatio / 1000) * 1000;
    const bufferGbp = Math.max(0, requiredSoftCommitsGbp - targetRaiseGbp);
    const avgChequeGbp = Math.round(targetRaiseGbp / committedLps);
    const extraLpsNeeded = Math.max(1, Math.ceil(bufferGbp / Math.max(avgChequeGbp, 1)));

    // Deterministic complexity-driven timeline (no manual stage sliders)
    const defaultsManual = defaultTimingFor(
      "manual",
      currencyMix,
      committedLps,
      lpProfile,
      dealType
    );
    const defaultsPlatform = defaultTimingFor(
      "platform",
      currencyMix,
      committedLps,
      lpProfile,
      dealType
    );

    const manualBaselineTotal = Math.max(
      2,
      defaultsManual.setupDays +
        defaultsManual.kycDays +
        defaultsManual.wireDays -
        (defaultsManual.overlapDays || 0)
    );
    const platformTotal = Math.max(
      2,
      defaultsPlatform.setupDays +
        defaultsPlatform.kycDays +
        defaultsPlatform.wireDays -
        (defaultsPlatform.overlapDays || 0)
    );

    const rawLastClose = inputs.lastCloseDays;
    const parsedLastClose =
      rawLastClose !== "" && rawLastClose !== null && rawLastClose !== undefined
        ? Number(rawLastClose)
        : NaN;
    const usingLastClose = Number.isFinite(parsedLastClose) && parsedLastClose >= 2;
    const lastCloseDays = usingLastClose ? clamp(Math.round(parsedLastClose), 2, 60) : null;

    const manualTotal = usingLastClose ? lastCloseDays : manualBaselineTotal;
    const totalDays = workflowMode === "platform" ? platformTotal : manualTotal;
    const deltaDays = founderDeadlineDays - totalDays;
    const daysSaved = Math.max(0, manualTotal - platformTotal);

    let status = "ON_TRACK";
    if (deltaDays < 0) {
      status = "AT_RISK";
    } else if (deltaDays <= 2) {
      status = "TIGHT";
    }

    const activeDefs = workflowMode === "platform" ? defaultsPlatform : defaultsManual;
    const milestones = computeRunbookMilestones(totalDays, founderDeadlineDays);

    // Verified Odin UK Bare Trust Investor GBP rule (pricing.joinodin.com, checked Dec 2026)
    const ratePct = 2.5;
    const capGbp = 20000;
    const floorGbp = 4000;

    const rawPctFee = Math.round((targetRaiseGbp * ratePct) / 100);
    const odinFeeGbp = Math.min(capGbp, Math.max(floorGbp, rawPctFee));
    const feeTag =
      rawPctFee <= floorGbp
        ? "£4k min applies"
        : rawPctFee >= capGbp
        ? "£20k cap applies"
        : "2.5% standard";
    const odinFeePctOfRaise = Number(((odinFeeGbp / targetRaiseGbp) * 100).toFixed(2));
    const feePerLpGbp = Math.round(odinFeeGbp / Math.max(committedLps, 1));
    const sub100kDrag = targetRaiseGbp < 100000;

    const parsedAlt = Number(inputs.altQuoteGbp);
    const hasAltQuote = Number.isFinite(parsedAlt) && parsedAlt > 0;
    const altFeePctOfRaise = hasAltQuote
      ? Number(((parsedAlt / targetRaiseGbp) * 100).toFixed(2))
      : null;

    return {
      targetRaiseGbp,
      founderDeadlineDays,
      committedLps,
      dropOffPct,
      avgChequeGbp,
      requiredSoftCommitsGbp,
      bufferGbp,
      extraLpsNeeded,
      lpProfile,
      dealType,
      setupDays: activeDefs.setupDays,
      kycDays: activeDefs.kycDays,
      wireDays: activeDefs.wireDays,
      overlapDays: activeDefs.overlapDays,
      manualTotal,
      platformTotal,
      usingLastClose,
      lastCloseDays,
      totalDays,
      deltaDays,
      daysSaved,
      status,
      overrunDays: milestones.overrunDays,
      planEndDay: milestones.planEndDay,
      kycDueDay: milestones.kycDueDay,
      wireCutoffDay: milestones.wireCutoffDay,
      ratePct,
      floorGbp,
      capGbp,
      feeTag,
      odinFeeGbp,
      odinFeePctOfRaise,
      feePerLpGbp,
      sub100kDrag,
      hasAltQuote,
      altQuoteGbp: hasAltQuote ? Math.round(parsedAlt) : null,
      altFeePctOfRaise,
    };
  }

  function buildClosingRunbook(inputs, calc) {
    const deadline = calc.founderDeadlineDays;
    const totalDays = calc.totalDays;
    const isManual = inputs.workflowMode !== "platform";
    const mix = inputs.currencyMix || "GBP_ONLY";
    const m = computeRunbookMilestones(totalDays, deadline);

    const step1Win = m.s1End === 1 ? "Day 1" : "Day 1 to Day " + m.s1End;
    const step2Win =
      m.s2Start === m.kycDueDay
        ? "Day " + m.s2Start
        : "Day " + m.s2Start + " to Day " + m.kycDueDay;
    const step4Win =
      m.s4Start === m.planEndDay
        ? "Day " + m.planEndDay
        : "Day " + m.s4Start + " to Day " + m.planEndDay;

    const paceLabel =
      isManual && calc.usingLastClose ? "your " + totalDays + "d last close" : totalDays + "d estimated";

    let headline = "Operational Closing Plan (" + paceLabel + " vs " + deadline + "d deadline)";
    let step2Action = isManual
      ? "Run KYC/KYB checks in parallel with external legal drafting so onboarding finishes by Day " + m.kycDueDay + "."
      : "Share single SPV invite link; automated KYC/AML runs alongside bank account setup by Day " + m.kycDueDay + ".";

    if (m.overrunDays > 0) {
      headline =
        "Overrun Alert: " +
        paceLabel +
        " vs " +
        deadline +
        "d deadline (" +
        m.overrunDays +
        "d over)";
      step2Action = isManual
        ? "Current pace misses close by " +
          m.overrunDays +
          "d. Pre-collect KYC docs before signing or switch to same-day SPV setup to finish KYC by Day " +
          m.kycDueDay +
          "."
        : "Complexity exceeds your " +
          deadline +
          "d window by " +
          m.overrunDays +
          "d. Ask the founder for a " +
          m.overrunDays +
          "d extension or run a rolling close for slower entity/international wires.";
    }

    let fxRisk = "Late UK faster-payment transfers from LPs hitting daily personal bank caps.";
    let fxAction = "Remind UK LPs early to check transfer limits ahead of Day " + m.wireCutoffDay + ".";
    if (mix === "GBP_EUR_USD") {
      fxRisk = "USD/EUR SWIFT settlement lags or intermediary bank deductions leaving net wired cash short.";
      fxAction = "Share GBP/USD/EUR wire instructions early and enforce cut-off on Day " + m.wireCutoffDay + ".";
    } else if (mix === "GBP_EUR") {
      fxRisk = "EUR-to-GBP settlement delays and currency conversion timing across LP wires.";
      fxAction = "Set an earlier EUR cut-off on Day " + Math.max(m.s2Start, m.wireCutoffDay - 1) + ".";
    }

    const schedule = [
      {
        window: step1Win,
        owner: "Syndicate Lead",
        action:
          "Line up £" +
          calc.requiredSoftCommitsGbp.toLocaleString("en-GB") +
          " in soft commitments (" +
          (calc.committedLps + calc.extraLpsNeeded) +
          " LPs including " +
          calc.extraLpsNeeded +
          " backup seats) for " +
          calc.dropOffPct +
          "% assumed drop-off.",
      },
      {
        window: step2Win,
        owner: isManual ? "Lead + External Lawyer" : "SPV Platform",
        action: step2Action,
      },
      {
        window: "Day " + m.wireCutoffDay + " (Hard Cut-Off)",
        owner: "Syndicate Lead",
        action:
          "Close bank transfers on Day " +
          m.wireCutoffDay +
          " and allocate any unpaid seats to standby backup LPs.",
      },
      {
        window: step4Win,
        owner: "Lead + Settlement",
        action: "Reconcile cleared funds and sign final startup closing docs by Day " + m.planEndDay + ".",
      },
    ];

    if (m.overrunDays === 0 && deadline > m.planEndDay) {
      const slackDays = deadline - m.planEndDay;
      schedule.push({
        window:
          slackDays === 1
            ? "Day " + deadline + " (1d Buffer)"
            : "Day " + (m.planEndDay + 1) + " to Day " + deadline + " (" + slackDays + "d Buffer)",
        owner: "Margin vs Deadline",
        action:
          "Estimated close completes on Day " +
          m.planEndDay +
          ", leaving " +
          slackDays +
          " day(s) of buffer before Day " +
          deadline +
          ".",
      });
    }

    const failurePoints = [
      {
        risk:
          "Assumed " +
          calc.dropOffPct +
          "% LP drop-off creates a £" +
          calc.bufferGbp.toLocaleString("en-GB") +
          " gap if unbuffered.",
        mitigation: "Keep " + calc.extraLpsNeeded + " backup LPs ready before Day " + m.wireCutoffDay + ".",
      },
      { risk: fxRisk, mitigation: fxAction },
      {
        risk:
          calc.lpProfile === "entities_mixed"
            ? "Entity/trust KYB UBO reviews take longer than individual checks."
            : "Unverified LPs stalling close to the wire cut-off.",
        mitigation: "Collect KYC before releasing final wire details; treat unpaid seats as lapsed after Day " + m.wireCutoffDay + ".",
      },
    ];

    return {
      headline,
      schedule,
      failurePoints,
      complianceBoundary: "Illustrative operational workflow only. Not legal, tax, or investment advice.",
    };
  }

  function formatCurrencyLabel(currencyMix) {
    if (currencyMix === "GBP_EUR_USD") return "GBP/USD/EUR";
    if (currencyMix === "GBP_EUR") return "GBP/EUR";
    return "GBP";
  }

  function buildTrackerRows(calc, inputs) {
    const rows = [];
    const baseCheque = Math.floor(calc.targetRaiseGbp / calc.committedLps);
    const remainder = calc.targetRaiseGbp - baseCheque * calc.committedLps;
    const kycDue = "Day " + calc.kycDueDay;
    const wireCutoff = "Day " + calc.wireCutoffDay;
    const currencyLabel = formatCurrencyLabel(inputs && inputs.currencyMix);

    for (let i = 1; i <= calc.committedLps; i++) {
      const amount = i === calc.committedLps ? baseCheque + remainder : baseCheque;
      rows.push({
        lp: "LP-" + String(i).padStart(2, "0"),
        currency: currencyLabel,
        amount: amount,
        seatType: "Core",
        kycDone: "N",
        wireReceived: "N",
        backup: "N",
        kycDue: kycDue,
        wireCutoff: wireCutoff,
        riskFlag: "KYC PENDING",
      });
    }

    for (let j = 1; j <= calc.extraLpsNeeded; j++) {
      rows.push({
        lp: "BK-" + String(j).padStart(2, "0"),
        currency: currencyLabel,
        amount: calc.avgChequeGbp,
        seatType: "Backup",
        kycDone: "N",
        wireReceived: "N",
        backup: "Y",
        kycDue: kycDue,
        wireCutoff: wireCutoff,
        riskFlag: "STANDBY BUFFER",
      });
    }

    return rows;
  }

  function getTrackerPreviewRows(calc, inputs) {
    const all = buildTrackerRows(calc, inputs);
    const committed = all.filter(function (r) {
      return r.backup === "N";
    });
    const backups = all.filter(function (r) {
      return r.backup === "Y";
    });
    const preview = committed.slice(0, 2);
    if (backups.length > 0) preview.push(backups[0]);
    return preview;
  }

  function csvCell(val) {
    const str = String(val === null || val === undefined ? "" : val);
    if (/[",\r\n]/.test(str)) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  function buildTrackerSheetModel(inputs, calc) {
    const safeInputs = inputs || {};
    const rows = buildTrackerRows(calc, safeInputs);
    const diyDefs = defaultTimingFor(
      "manual",
      safeInputs.currencyMix,
      calc.committedLps,
      calc.lpProfile,
      calc.dealType
    );
    const odinDefs = defaultTimingFor(
      "platform",
      safeInputs.currencyMix,
      calc.committedLps,
      calc.lpProfile,
      calc.dealType
    );

    const firstDataRow = 14;
    const lastDataRow = firstDataRow + rows.length - 1;
    const alreadyFast = calc.usingLastClose && calc.manualTotal <= calc.platformTotal;
    const backupCashTotal = rows.reduce(function (sum, r) {
      return r.backup === "Y" ? sum + Number(r.amount || 0) : sum;
    }, 0);

    function cellVal(v, s) {
      return { v: v, s: s || 0 };
    }

    function cellFormula(f, cached, isStr, s) {
      return { f: f, v: cached, isStr: Boolean(isStr), s: s || 0 };
    }

    const clearedCashFormula = 'SUMIF(F14:F' + lastDataRow + ',"Y",C14:C' + lastDataRow + ")";
    const shortfallFormula = "MAX(0,B2-B3)";
    const standbyCashFormula =
      'SUMIFS(C14:C' + lastDataRow + ',D14:D' + lastDataRow + ',"Backup",F14:F' + lastDataRow + ',"N")';
    const closeStatusFormula =
      'IF(B3=0,"WAITING FOR PAYMENTS",IF(B3>=B2,"READY TO CLOSE",IF(B3+F3>=B2,"AT RISK - CHASE & HOLD BACKUPS","CRITICAL SHORTFALL - ADD LPs")))';
    const pendingKycFormula = 'COUNTIF(E14:E' + lastDataRow + ',"N")';
    const pendingWireFormula = 'COUNTIF(F14:F' + lastDataRow + ',"N")';
    const coreBottleneckFormula = 'COUNTIF(I14:I' + lastDataRow + ',"*PENDING")';

    const s1Diff = Math.max(0, diyDefs.setupDays - odinDefs.setupDays);
    const s2Diff = Math.max(0, diyDefs.kycDays - odinDefs.kycDays);
    const s3Diff = Math.max(0, diyDefs.wireDays - odinDefs.wireDays);
    const totDiff = Math.max(0, calc.manualTotal - calc.platformTotal);

    const sheetRows = [
      [
        cellVal("SPV CLOSE-RISK & SPEED TRACKER (Illustrative Concept - Not Affiliated with Odin)", 1),
        cellVal("", 1),
        cellVal("", 1),
        cellVal("", 1),
        cellVal("", 1),
        cellVal("", 1),
        cellVal("", 1),
        cellVal("", 1),
        cellVal("", 1),
      ],
      [
        cellVal("Target Raise (GBP)", 3),
        cellVal(calc.targetRaiseGbp, 4),
        cellVal("Soft-Commit Target (GBP)", 3),
        cellVal(calc.requiredSoftCommitsGbp, 4),
        cellVal("Founder Deadline (Days)", 3),
        cellVal(calc.founderDeadlineDays, 3),
        cellVal("KYC / Wire Cut-Off", 3),
        cellVal("Day " + calc.kycDueDay + " / Day " + calc.wireCutoffDay, 0),
        cellVal(calc.usingLastClose ? "Your Last Close: " + calc.manualTotal + "d" : "DIY Model: " + calc.manualTotal + "d", 0),
      ],
      [
        cellVal("Cleared Cash (GBP)", 3),
        cellFormula(clearedCashFormula, 0, false, 4),
        cellVal("Shortfall vs Deadline (GBP)", 3),
        cellFormula(shortfallFormula, calc.targetRaiseGbp, false, 4),
        cellVal("Standby Backup Cash (GBP)", 3),
        cellFormula(standbyCashFormula, backupCashTotal, false, 4),
        cellVal("Close Risk Status (Auto)", 3),
        cellFormula(closeStatusFormula, "WAITING FOR PAYMENTS", true, 8),
        cellVal("", 0),
      ],
      [
        cellVal("Pending KYC (All LPs)", 3),
        cellFormula(pendingKycFormula, rows.length, false, 8),
        cellVal("Pending Wires (All LPs)", 3),
        cellFormula(pendingWireFormula, rows.length, false, 8),
        cellVal("Core Pending (KYC / Wire)", 3),
        cellFormula(coreBottleneckFormula, calc.committedLps, false, 8),
        cellVal("Odin UK Bare Trust Est.", 3),
        cellVal("£" + calc.odinFeeGbp.toLocaleString("en-GB") + " (~£" + calc.feePerLpGbp.toLocaleString("en-GB") + "/LP)", 0),
        cellVal("pricing.joinodin.com (Dec 2026)", 0),
      ],
      [],
      [
        cellVal("HOW ODIN COMPRESSES CLOSING RISK (Source: joinodin.com/products/english-trust vs Editable Model)", 1),
        cellVal("", 1),
        cellVal("", 1),
        cellVal("", 1),
        cellVal("", 1),
        cellVal("", 1),
        cellVal("", 1),
        cellVal("", 1),
        cellVal("", 1),
      ],
      [
        cellVal("Stage", 2),
        cellVal("Why Deals Miss Close (DIY Bottleneck)", 2),
        cellVal("How Odin Solves It", 2),
        cellVal("DIY Est. (d)", 2),
        cellVal("With Odin* (d)", 2),
        cellVal("Days Saved (Formula)", 2),
        cellVal("Target Cut-Off", 2),
        cellVal("Manual Chase Load", 2),
        cellVal("Boundary / Source", 2),
      ],
      [
        cellVal("1. SPV Setup & Docs", 3),
        cellVal("Lawyer drafting + entity/bank setup burns days before LPs can sign", 0),
        cellVal("Same-day SPV setup (most deals), bank account & LP docs", 0),
        cellVal(diyDefs.setupDays, 0),
        cellVal(odinDefs.setupDays, 0),
        cellFormula("MAX(0,D8-E8)", s1Diff, false, 8),
        cellVal("Day 1", 0),
        cellVal("Entity + Docs", 0),
        cellVal("joinodin.com/products/english-trust", 0),
      ],
      [
        cellVal("2. LP KYC / AML", 3),
        cellVal("PDF forms & entity KYB chase stall LPs close to founder deadline", 0),
        cellVal("1-link automated KYC/AML with human support (valid 3 yrs)", 0),
        cellVal(diyDefs.kycDays, 0),
        cellVal(odinDefs.kycDays, 0),
        cellFormula("MAX(0,D9-E9)", s2Diff, false, 8),
        cellVal("Day " + calc.kycDueDay, 0),
        cellVal(rows.length + " LPs x KYC", 0),
        cellVal("joinodin.com/products/english-trust", 0),
      ],
      [
        cellVal("3. Wires & Settlement", 3),
        cellVal("Slow transfers, FX lags & bank caps expose cash shortfall too late", 0),
        cellVal("Dedicated GBP/USD/EUR accounts, ongoing filings & distributions", 0),
        cellVal(diyDefs.wireDays, 0),
        cellVal(odinDefs.wireDays, 0),
        cellFormula("MAX(0,D10-E10)", s3Diff, false, 8),
        cellVal("Day " + calc.wireCutoffDay, 0),
        cellVal(rows.length + " LPs x Wire", 0),
        cellVal("Odin handles admin only; dates not guaranteed", 0),
      ],
      [
        cellVal("Total (incl. parallel overlap)", 3),
        cellVal(
          calc.usingLastClose
            ? "Your last close: " + calc.manualTotal + "d vs " + calc.founderDeadlineDays + "d deadline"
            : "Illustrative DIY: " + calc.manualTotal + "d vs " + calc.founderDeadlineDays + "d deadline",
          3
        ),
        cellVal(
          alreadyFast
            ? "Already at or below our model estimate with Odin"
            : "Saves ~" + calc.daysSaved + "d with Odin before founder cut-off",
          3
        ),
        cellVal(calc.manualTotal, 3),
        cellVal(calc.platformTotal, 3),
        cellFormula("MAX(0,D11-E11)", totDiff, false, 8),
        cellVal("Day " + calc.founderDeadlineDays, 3),
        cellVal(rows.length + " LPs x (KYC + Wire)", 3),
        cellVal("*With Odin (illustrative editable model)", 0),
      ],
      [],
      [
        cellVal("LP (Initials)", 2),
        cellVal("Currency", 2),
        cellVal("Amount (GBP)", 2),
        cellVal("Seat Type", 2),
        cellVal("KYC Done (Y/N)", 2),
        cellVal("Wire Cleared (Y/N)", 2),
        cellVal("KYC Due", 2),
        cellVal("Wire Cut-Off", 2),
        cellVal("Risk Flag (Auto Formula)", 2),
      ],
    ];

    rows.forEach(function (r, idx) {
      const excelRow = firstDataRow + idx;
      const isBackup = r.backup === "Y";
      const textStyle = isBackup ? 6 : 0;
      const moneyStyle = isBackup ? 7 : 5;
      const riskFormula =
        'IF(F' +
        excelRow +
        '="Y","CLEARED",IF(D' +
        excelRow +
        '="Backup","STANDBY BUFFER",IF(E' +
        excelRow +
        '="N","KYC PENDING","WIRE PENDING")))';
      sheetRows.push([
        cellVal(r.lp, textStyle),
        cellVal(r.currency, textStyle),
        cellVal(r.amount, moneyStyle),
        cellVal(r.seatType, textStyle),
        cellVal(r.kycDone, textStyle),
        cellVal(r.wireReceived, textStyle),
        cellVal(r.kycDue, textStyle),
        cellVal(r.wireCutoff, textStyle),
        cellFormula(riskFormula, r.riskFlag, true, isBackup ? 6 : 8),
      ]);
    });

    return { rows: rows, sheetRows: sheetRows, firstDataRow: firstDataRow, lastDataRow: lastDataRow };
  }

  function buildClosingTrackerCsv(inputs, calc) {
    const model = buildTrackerSheetModel(inputs, calc);
    return (
      "\uFEFF" +
      model.sheetRows
        .map(function (cols) {
          return cols
            .map(function (cell) {
              return csvCell(cell.f ? "=" + cell.f : cell.v);
            })
            .join(",");
        })
        .join("\r\n")
    );
  }

  function xmlEscape(str) {
    return String(str === null || str === undefined ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function colLetter(idx0) {
    let n = idx0 + 1;
    let letters = "";
    while (n > 0) {
      const rem = (n - 1) % 26;
      letters = String.fromCharCode(65 + rem) + letters;
      n = Math.floor((n - 1) / 26);
    }
    return letters;
  }

  let crcTableCache = null;
  function crc32(bytes) {
    if (!crcTableCache) {
      crcTableCache = new Uint32Array(256);
      for (let i = 0; i < 256; i++) {
        let c = i;
        for (let k = 0; k < 8; k++) {
          c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        }
        crcTableCache[i] = c >>> 0;
      }
    }
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = crcTableCache[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function buildStoreZip(entries) {
    const encoder = new TextEncoder();
    const localChunks = [];
    const centralChunks = [];
    let offset = 0;

    entries.forEach(function (entry) {
      const nameBytes = encoder.encode(entry.name);
      const dataBytes = typeof entry.data === "string" ? encoder.encode(entry.data) : entry.data;
      const crc = crc32(dataBytes);
      const size = dataBytes.length;

      const localHeader = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(localHeader.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0x5421, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      localHeader.set(nameBytes, 30);

      localChunks.push(localHeader, dataBytes);

      const centralHeader = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(centralHeader.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0x5421, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      centralHeader.set(nameBytes, 46);

      centralChunks.push(centralHeader);
      offset += localHeader.length + size;
    });

    const centralSize = centralChunks.reduce(function (sum, arr) {
      return sum + arr.length;
    }, 0);

    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    const totalLen = offset + centralSize + eocd.length;
    const out = new Uint8Array(totalLen);
    let pos = 0;
    localChunks.forEach(function (chunk) {
      out.set(chunk, pos);
      pos += chunk.length;
    });
    centralChunks.forEach(function (chunk) {
      out.set(chunk, pos);
      pos += chunk.length;
    });
    out.set(eocd, pos);
    return out;
  }

  function buildClosingTrackerXlsx(inputs, calc) {
    const model = buildTrackerSheetModel(inputs, calc);
    const colWidths = [28, 34, 38, 18, 18, 20, 18, 30, 34];

    const colsXml = colWidths
      .map(function (w, idx) {
        const c = idx + 1;
        return '<col min="' + c + '" max="' + c + '" width="' + w + '" customWidth="1"/>';
      })
      .join("");

    const rowsXml = model.sheetRows
      .map(function (cols, rowIdx0) {
        const rowNum = rowIdx0 + 1;
        if (!cols || cols.length === 0) {
          return '<row r="' + rowNum + '"/>';
        }
        const cellsXml = cols
          .map(function (cell, colIdx0) {
            const ref = colLetter(colIdx0) + rowNum;
            const styleAttr = cell.s ? ' s="' + cell.s + '"' : "";
            if (cell.f) {
              const typeAttr = cell.isStr ? ' t="str"' : "";
              const cachedXml =
                cell.v !== undefined && cell.v !== null && cell.v !== ""
                  ? "<v>" + xmlEscape(cell.v) + "</v>"
                  : cell.v === 0
                  ? "<v>0</v>"
                  : "";
              return "<c r=\"" + ref + "\"" + styleAttr + typeAttr + "><f>" + xmlEscape(cell.f) + "</f>" + cachedXml + "</c>";
            }
            if (typeof cell.v === "number" && Number.isFinite(cell.v)) {
              return "<c r=\"" + ref + "\"" + styleAttr + "><v>" + cell.v + "</v></c>";
            }
            const text = String(cell.v === null || cell.v === undefined ? "" : cell.v);
            const preserve = /^\s|\s$/.test(text) ? ' xml:space="preserve"' : "";
            return "<c r=\"" + ref + "\"" + styleAttr + ' t="inlineStr"><is><t' + preserve + ">" + xmlEscape(text) + "</t></is></c>";
          })
          .join("");
        return '<row r="' + rowNum + '">' + cellsXml + "</row>";
      })
      .join("");

    const contentTypesXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      "</Types>";

    const rootRelsXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      "</Relationships>";

    const workbookXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      "<sheets>" +
      '<sheet name="SPV Close-Risk Tracker" sheetId="1" r:id="rId1"/>' +
      "</sheets>" +
      '<calcPr calcId="191029" fullCalcOnLoad="1"/>' +
      "</workbook>";

    const workbookRelsXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      "</Relationships>";

    const stylesXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<numFmts count="1">' +
      '<numFmt numFmtId="164" formatCode="&quot;£&quot;#,##0"/>' +
      "</numFmts>" +
      '<fonts count="4">' +
      '<font><sz val="11"/><color rgb="FF111317"/><name val="Calibri"/></font>' +
      '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>' +
      '<font><b/><sz val="11"/><color rgb="FF111317"/><name val="Calibri"/></font>' +
      '<font><b/><sz val="11"/><color rgb="FF8A5A00"/><name val="Calibri"/></font>' +
      "</fonts>" +
      '<fills count="7">' +
      '<fill><patternFill patternType="none"/></fill>' +
      '<fill><patternFill patternType="gray125"/></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FF14171A"/></patternFill></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFE7F1DD"/></patternFill></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFF5F7F4"/></patternFill></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFFFF8E6"/></patternFill></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFF2F7EC"/></patternFill></fill>' +
      "</fills>" +
      '<borders count="2">' +
      "<border><left/><right/><top/><bottom/><diagonal/></border>" +
      '<border><left style="thin"><color rgb="FFD8DDD4"/></left><right style="thin"><color rgb="FFD8DDD4"/></right><top style="thin"><color rgb="FFD8DDD4"/></top><bottom style="thin"><color rgb="FFD8DDD4"/></bottom><diagonal/></border>' +
      "</borders>" +
      '<cellStyleXfs count="1">' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>' +
      "</cellStyleXfs>" +
      '<cellXfs count="9">' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>' +
      '<xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>' +
      '<xf numFmtId="0" fontId="2" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>' +
      '<xf numFmtId="164" fontId="2" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>' +
      '<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>' +
      '<xf numFmtId="0" fontId="3" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>' +
      '<xf numFmtId="164" fontId="3" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>' +
      '<xf numFmtId="0" fontId="2" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>' +
      "</cellXfs>" +
      '<cellStyles count="1">' +
      '<cellStyle name="Normal" xfId="0" builtinId="0"/>' +
      "</cellStyles>" +
      '<dxfs count="0"/>' +
      '<tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/>' +
      "</styleSheet>";

    const sheetXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<sheetViews><sheetView workbookViewId="0"/></sheetViews>' +
      "<cols>" +
      colsXml +
      "</cols>" +
      "<sheetData>" +
      rowsXml +
      "</sheetData>" +
      "</worksheet>";

    return buildStoreZip([
      { name: "[Content_Types].xml", data: contentTypesXml },
      { name: "_rels/.rels", data: rootRelsXml },
      { name: "xl/workbook.xml", data: workbookXml },
      { name: "xl/_rels/workbook.xml.rels", data: workbookRelsXml },
      { name: "xl/styles.xml", data: stylesXml },
      { name: "xl/worksheets/sheet1.xml", data: sheetXml },
    ]);
  }

  function buildMarkdownBrief(inputs, calc, runbook) {
    const perLpLine =
      inputs.feePayer === "lps_pro_rata"
        ? ` (~£${calc.feePerLpGbp.toLocaleString("en-GB")} / LP pro-rata)`
        : "";
    const timingLabel = calc.usingLastClose
      ? `Your Last Close (${calc.totalDays} days entered)`
      : inputs.workflowMode === "platform"
      ? `With Odin (illustrative: ${calc.totalDays} days, Setup ${calc.setupDays}d + KYC ${calc.kycDays}d + Wires ${calc.wireDays}d - ${calc.overlapDays}d parallel overlap)`
      : `Illustrative DIY (${calc.totalDays} days, Setup ${calc.setupDays}d + KYC ${calc.kycDays}d + Wires ${calc.wireDays}d - ${calc.overlapDays}d parallel overlap)`;
    const comparisonNote =
      calc.usingLastClose && calc.manualTotal <= calc.platformTotal
        ? `Your last close (${calc.totalDays}d) is already at or below our ${calc.platformTotal}d illustrative timeline with Odin.`
        : `With Odin saves ~${calc.daysSaved} days vs ${calc.usingLastClose ? "your last close" : "illustrative DIY"} (illustrative model).`;
    const profileLabel =
      calc.lpProfile === "entities_mixed" ? "Mixed / Entities & trusts (KYB)" : "Individual angels (KYC)";
    const structureLabel =
      calc.dealType === "secondary_complex" ? "Secondary / transfer review" : "Standard primary";

    const lines = [
      "# Same-Day SPV Launch Spec",
      "",
      "> Deal intake parameters to speed up SPV onboarding. Illustrative operational spec only; not financial, legal, or tax advice.",
      "",
      "## 1. Deal & Vehicle Intake",
      `- **Target Allocation:** £${calc.targetRaiseGbp.toLocaleString("en-GB")} (+£${calc.bufferGbp.toLocaleString("en-GB")} drop-off buffer = £${calc.requiredSoftCommitsGbp.toLocaleString("en-GB")} soft-commit target)`,
      `- **Vehicle Structure:** UK Bare Trust (2.5%, £4k min, £20k cap · ${calc.feeTag})`,
      `- **LP Seats:** ${calc.committedLps} target + ${calc.extraLpsNeeded} backup (~£${calc.avgChequeGbp.toLocaleString("en-GB")} avg cheque)`,
      `- **LP Profile & Currencies:** ${profileLabel} · ${String(inputs.currencyMix || "GBP_ONLY").replace(/_/g, " + ")}`,
      `- **Deal Structure:** ${structureLabel}`,
      `- **Fee Payer:** ${inputs.feePayer}`,
      `- **Estimated Platform Fee (pricing.joinodin.com, Dec 2026):** £${calc.odinFeeGbp.toLocaleString("en-GB")} (${calc.odinFeePctOfRaise}% on target raise)${perLpLine}`,
      "",
      "## 2. Timing & Deadlines",
      `- **Founder Deadline:** Day ${calc.founderDeadlineDays}`,
      `- **Active Estimate:** ${timingLabel}`,
      `- **KYC Cut-Off / Hard Wire Cut-Off:** Day ${calc.kycDueDay} / Day ${calc.wireCutoffDay}`,
      `- **Margin vs Deadline:** ${calc.status} (${calc.deltaDays >= 0 ? "+" + calc.deltaDays : calc.deltaDays} days) · ${comparisonNote}`,
    ];

    if (calc.hasAltQuote) {
      lines.push(
        `- **User Lawyer/Alt Quote:** £${calc.altQuoteGbp.toLocaleString("en-GB")} (${calc.altFeePctOfRaise}% of raise)`
      );
    }

    if (runbook && runbook.schedule) {
      lines.push("", "## 3. Closing Plan", `**${runbook.headline}**`, "");
      runbook.schedule.forEach(function (step) {
        lines.push(`- **${step.window} (${step.owner}):** ${step.action}`);
      });
      if (runbook.failurePoints) {
        lines.push("", "### Key Failure Points");
        runbook.failurePoints.forEach(function (fp) {
          lines.push(`- **Risk:** ${fp.risk} | **Mitigation:** ${fp.mitigation}`);
        });
      }
    }

    return lines.join("\n");
  }

  const exported = {
    PRESETS: PRESETS,
    defaultTimingFor: defaultTimingFor,
    calculateScenario: calculateScenario,
    buildClosingRunbook: buildClosingRunbook,
    buildTrackerRows: buildTrackerRows,
    getTrackerPreviewRows: getTrackerPreviewRows,
    buildClosingTrackerCsv: buildClosingTrackerCsv,
    buildClosingTrackerXlsx: buildClosingTrackerXlsx,
    buildMarkdownBrief: buildMarkdownBrief,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  } else {
    globalScope.SPVEngine = exported;
  }
})(typeof window !== "undefined" ? window : globalThis);
