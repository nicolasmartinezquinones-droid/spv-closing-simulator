(function () {
  "use strict";

  const Engine = window.SPVEngine;

  const els = {
    presetBtns: document.querySelectorAll(".preset-pill"),
    targetRaise: document.getElementById("targetRaise"),
    targetRaiseVal: document.getElementById("targetRaiseVal"),
    sub100kWarning: document.getElementById("sub100kWarning"),
    founderDeadline: document.getElementById("founderDeadline"),
    founderDeadlineVal: document.getElementById("founderDeadlineVal"),
    committedLps: document.getElementById("committedLps"),
    committedLpsVal: document.getElementById("committedLpsVal"),

    dropOffSegments: document.getElementById("dropOffSegments"),
    currencySegments: document.getElementById("currencySegments"),
    workflowSegments: document.getElementById("workflowSegments"),

    dropOffBtns: document.querySelectorAll("[data-dropoff]"),
    currencyBtns: document.querySelectorAll("[data-currency]"),
    workflowBtns: document.querySelectorAll("[data-workflow]"),

    lastCloseDays: document.getElementById("lastCloseDays"),
    lastCloseBadge: document.getElementById("lastCloseBadge"),
    lpProfile: document.getElementById("lpProfile"),
    dealType: document.getElementById("dealType"),
    altQuoteGbp: document.getElementById("altQuoteGbp"),
    feePayer: document.getElementById("feePayer"),

    statusPill: document.getElementById("statusPill"),
    daysSavedPill: document.getElementById("daysSavedPill"),
    heroVerdictHeadline: document.getElementById("heroVerdictHeadline"),

    requiredSoftVal: document.getElementById("requiredSoftVal"),
    requiredSoftSub: document.getElementById("requiredSoftSub"),
    odinFeeImpactVal: document.getElementById("odinFeeImpactVal"),
    odinFeeImpactSub: document.getElementById("odinFeeImpactSub"),
    daysReclaimedVal: document.getElementById("daysReclaimedVal"),
    daysReclaimedSub: document.getElementById("daysReclaimedSub"),
    speedMiniDiyBar: document.getElementById("speedMiniDiyBar"),
    speedMiniDiyLbl: document.getElementById("speedMiniDiyLbl"),
    speedMiniOdinBar: document.getElementById("speedMiniOdinBar"),
    speedMiniOdinLbl: document.getElementById("speedMiniOdinLbl"),

    rowFeeKey: document.getElementById("rowFeeKey"),
    rowFeeVal: document.getElementById("rowFeeVal"),

    jumpToRunbookBtn: document.getElementById("jumpToRunbookBtn"),
    openTrackerFromStagesBtn: document.getElementById("openTrackerFromStagesBtn"),
    copilotSection: document.getElementById("copilotSection"),
    trackerGateSection: document.getElementById("trackerGateSection"),
    aiOutputBox: document.getElementById("aiOutputBox"),

    sheetTargetChip: document.getElementById("sheetTargetChip"),
    sheetKycChip: document.getElementById("sheetKycChip"),
    sheetCutoffChip: document.getElementById("sheetCutoffChip"),
    lockedMoreRowsTag: document.getElementById("lockedMoreRowsTag"),
    appealRowCount: document.getElementById("appealRowCount"),
    trackerPreviewBody: document.getElementById("trackerPreviewBody"),

    leadForm: document.getElementById("leadForm"),
    leadEmail: document.getElementById("leadEmail"),
    leadRole: document.getElementById("leadRole"),
    leadDealSize: document.getElementById("leadDealSize"),
    leadTimeline: document.getElementById("leadTimeline"),
    leadSubmitBtn: document.getElementById("leadSubmitBtn"),
    leadError: document.getElementById("leadError"),
    unlockedPanel: document.getElementById("unlockedPanel"),
    downloadCsvBtn: document.getElementById("downloadCsvBtn"),
    copyBriefBtn: document.getElementById("copyBriefBtn"),
    viewCrmPayloadBtn: document.getElementById("viewCrmPayloadBtn"),
    crmJsonPreview: document.getElementById("crmJsonPreview"),

    trackerModal: document.getElementById("trackerModal"),
    closeTrackerModalBtn: document.getElementById("closeTrackerModalBtn"),
    modalStatusPill: document.getElementById("modalStatusPill"),
    modalSpeedPill: document.getElementById("modalSpeedPill"),
    trackerModalTitle: document.getElementById("trackerModalTitle"),
    trackerModalSub: document.getElementById("trackerModalSub"),
    modalSheetTargetChip: document.getElementById("modalSheetTargetChip"),
    modalSheetBufferChip: document.getElementById("modalSheetBufferChip"),
    modalSheetEdgeChip: document.getElementById("modalSheetEdgeChip"),
    modalTrackerPreviewBody: document.getElementById("modalTrackerPreviewBody"),
    modalLeadForm: document.getElementById("modalLeadForm"),
    modalLeadEmail: document.getElementById("modalLeadEmail"),
    modalLeadRole: document.getElementById("modalLeadRole"),
    modalLeadDealSize: document.getElementById("modalLeadDealSize"),
    modalLeadTimeline: document.getElementById("modalLeadTimeline"),
    modalLeadSubmitBtn: document.getElementById("modalLeadSubmitBtn"),
    modalLeadError: document.getElementById("modalLeadError"),
    modalUnlockedPanel: document.getElementById("modalUnlockedPanel"),
    modalDownloadCsvBtn: document.getElementById("modalDownloadCsvBtn"),
    modalCopyBriefBtn: document.getElementById("modalCopyBriefBtn"),
    modalViewCrmPayloadBtn: document.getElementById("modalViewCrmPayloadBtn"),

    linearToast: document.getElementById("linearToast"),
    linearToastText: document.getElementById("linearToastText"),

    archModal: document.getElementById("archModal"),
    openArchModalBtn: document.getElementById("openArchModalBtn"),
    closeArchModalBtn: document.getElementById("closeArchModalBtn"),
  };

  const state = {
    dropOffPct: 25,
    currencyMix: "GBP_ONLY",
    workflowMode: "manual",
    lastCalc: null,
    lastInputs: null,
    lastRunbook: null,
    toastTimer: null,
    unlocked: false,
    modalDismissed: false,
    hasInteracted: false,
    autoPopupShown: false,
  };

  function gbp(n) {
    return "£" + Math.round(Number(n)).toLocaleString("en-GB");
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showToast(msg) {
    els.linearToastText.textContent = msg;
    els.linearToast.classList.add("is-visible");
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () {
      els.linearToast.classList.remove("is-visible");
    }, 2800);
  }

  function positionGlider(container) {
    if (!container) return;
    const glider = container.querySelector(".seg-glider");
    const active = container.querySelector(".seg-pill.active");
    if (!glider || !active) return;
    const padOffset = container.classList.contains("compact") ? 3 : 4;
    glider.style.width = active.offsetWidth + "px";
    glider.style.transform = "translateX(" + (active.offsetLeft - padOffset) + "px)";
  }

  function positionAllGliders() {
    positionGlider(els.dropOffSegments);
    positionGlider(els.currencySegments);
    positionGlider(els.workflowSegments);
  }

  function paintSliderTrack(slider) {
    const min = Number(slider.min) || 0;
    const max = Number(slider.max) || 100;
    const val = Number(slider.value) || min;
    const pct = Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100));
    slider.style.background =
      "linear-gradient(90deg, #e7f1dd 0%, #262b20 " +
      pct +
      "%, #1f1f1d " +
      pct +
      "%, #1f1f1d 100%)";
  }

  function setActiveSegment(nodeList, attr, value, container) {
    nodeList.forEach(function (btn) {
      btn.classList.toggle("active", String(btn.dataset[attr]) === String(value));
    });
    if (container) positionGlider(container);
  }

  function readInputs() {
    return {
      targetRaiseGbp: Number(els.targetRaise.value),
      founderDeadlineDays: Number(els.founderDeadline.value),
      committedLps: Number(els.committedLps.value),
      dropOffPct: state.dropOffPct,
      currencyMix: state.currencyMix,
      workflowMode: state.workflowMode,
      lastCloseDays: els.lastCloseDays.value.trim(),
      lpProfile: els.lpProfile.value,
      dealType: els.dealType.value,
      altQuoteGbp: els.altQuoteGbp.value,
      feePayer: els.feePayer.value,
    };
  }

  function renderRunbook(inputs, calc) {
    const runbook = Engine.buildClosingRunbook(inputs, calc);
    state.lastRunbook = runbook;

    const diyDefs = Engine.defaultTimingFor(
      "manual",
      inputs.currencyMix,
      inputs.committedLps,
      inputs.lpProfile,
      inputs.dealType
    );
    const odinDefs = Engine.defaultTimingFor(
      "platform",
      inputs.currencyMix,
      inputs.committedLps,
      inputs.lpProfile,
      inputs.dealType
    );

    const stages = [
      {
        title: "SPV Setup & Docs",
        diyDays: diyDefs.setupDays,
        odinDays: odinDefs.setupDays,
        why:
          odinDefs.setupDays <= 1
            ? "Odin handles entity, bank account & LP docs same-day (most deals)."
            : "Same-day SPV core + transfer review docs in parallel.",
      },
      {
        title: calc.lpProfile === "entities_mixed" ? "LP KYC & Entity KYB" : "LP KYC Onboarding",
        diyDays: diyDefs.kycDays,
        odinDays: odinDefs.kycDays,
        why: "1 link for LPs to commit + complete automated KYC with support.",
      },
      {
        title: "Capital & Wires",
        diyDays: diyDefs.wireDays,
        odinDays: odinDefs.wireDays,
        why: "Dedicated GBP, USD & EUR accounts inside the same LP flow.",
      },
    ];

    const maxStageDays = Math.max(
      1,
      Math.max.apply(
        null,
        stages.map(function (st) {
          return Math.max(st.diyDays, st.odinDays);
        })
      )
    );

    const cardsHtml = stages
      .map(function (st) {
        const diff = st.diyDays - st.odinDays;
        const savePill = diff > 0 ? "-" + diff + "d" : "Same";
        const diyPct = Math.round((st.diyDays / maxStageDays) * 100);
        const odinPct = Math.round((st.odinDays / maxStageDays) * 100);
        return (
          '<div class="stage-compare-card">' +
          '<div class="stage-card-top"><strong>' +
          escapeHtml(st.title) +
          '</strong><span class="stage-save-pill">' +
          savePill +
          "</span></div>" +
          '<div class="stage-bar-pair">' +
          '<div class="stage-bar-line"><span class="stage-bar-label">DIY</span><div class="stage-bar-track"><div class="stage-bar-fill is-diy" style="width:' +
          diyPct +
          '%"></div></div><span class="stage-bar-days">' +
          st.diyDays +
          "d</span></div>" +
          '<div class="stage-bar-line"><span class="stage-bar-label">Odin*</span><div class="stage-bar-track"><div class="stage-bar-fill is-odin" style="width:' +
          odinPct +
          '%"></div></div><span class="stage-bar-days">' +
          st.odinDays +
          "d</span></div>" +
          "</div>" +
          '<p class="stage-card-why">' +
          escapeHtml(st.why) +
          "</p></div>"
        );
      })
      .join("");

    const milestoneSummary =
      calc.overrunDays > 0
        ? "Runbook flags " + calc.overrunDays + "d over"
        : "Closes Day " + calc.planEndDay + " (" + (calc.founderDeadlineDays - calc.planEndDay) + "d Buffer)";

    const alreadyFast = calc.usingLastClose && calc.manualTotal <= calc.platformTotal;
    const footText = alreadyFast
      ? "You're already at or below our model estimate (" +
        calc.manualTotal +
        "d vs " +
        calc.platformTotal +
        "d with Odin). Stages above reflect illustrative deal complexity."
      : calc.usingLastClose
      ? "Your entered " +
        calc.manualTotal +
        "d last close vs " +
        calc.platformTotal +
        "d with Odin (+" +
        calc.daysSaved +
        "d saved). Illustrative model; Odin handles SPV admin, not guaranteed dates."
      : "Totals include parallel overlap (" +
        calc.manualTotal +
        "d DIY vs " +
        calc.platformTotal +
        "d with Odin: +" +
        calc.daysSaved +
        "d saved). Illustrative editable model.";

    els.aiOutputBox.innerHTML =
      '<div class="stage-compare-head">' +
      '<div class="stage-compare-title">' +
      escapeHtml(runbook.headline) +
      "</div>" +
      '<div class="stage-milestone-pills">' +
      '<span class="stage-milestone-pill">Deadline: ' +
      calc.founderDeadlineDays +
      "d</span>" +
      '<span class="stage-milestone-pill">KYC due Day ' +
      calc.kycDueDay +
      "</span>" +
      '<span class="stage-milestone-pill">Wires Day ' +
      calc.wireCutoffDay +
      "</span>" +
      '<span class="stage-milestone-pill">' +
      escapeHtml(milestoneSummary) +
      "</span></div></div>" +
      '<div class="stage-compare-list">' +
      cardsHtml +
      '</div><p class="stage-compare-foot">' +
      escapeHtml(footText) +
      "</p>";
  }

  function buildTrackerPreviewRowsHtml(previewRows) {
    return previewRows
      .map(function (r) {
        const cls = r.backup === "Y" ? ' class="is-backup-row"' : "";
        const riskCls = r.backup === "Y" ? "risk-chip is-standby" : "risk-chip is-chase";
        return (
          "<tr" +
          cls +
          "><td>" +
          escapeHtml(r.lp) +
          "</td><td>" +
          r.amount.toLocaleString("en-GB") +
          "</td><td>" +
          escapeHtml(r.seatType) +
          "</td><td>" +
          escapeHtml(r.kycDone) +
          "</td><td>" +
          escapeHtml(r.wireReceived) +
          "</td><td>" +
          escapeHtml(r.wireCutoff) +
          '</td><td><span class="' +
          riskCls +
          '">' +
          escapeHtml(r.riskFlag) +
          "</span></td></tr>"
        );
      })
      .join("");
  }

  function renderTrackerPreview(inputs, calc) {
    const totalRows = calc.committedLps + calc.extraLpsNeeded;
    const alreadyFast = calc.usingLastClose && calc.manualTotal <= calc.platformTotal;
    const bufferChipText = "+" + gbp(calc.bufferGbp) + " · " + calc.extraLpsNeeded + " LPs";
    const edgeChipText = alreadyFast ? "Already fast" : "Save ~" + calc.daysSaved + "d*";

    els.appealRowCount.textContent = String(totalRows);
    els.sheetTargetChip.textContent = gbp(calc.targetRaiseGbp);
    els.sheetKycChip.textContent = bufferChipText;
    els.sheetCutoffChip.textContent = edgeChipText;
    els.lockedMoreRowsTag.textContent = String(Math.max(0, totalRows - 3));

    const previewHtml = buildTrackerPreviewRowsHtml(Engine.getTrackerPreviewRows(calc, inputs));
    els.trackerPreviewBody.innerHTML = previewHtml;
    els.modalTrackerPreviewBody.innerHTML = previewHtml;

    els.modalSheetTargetChip.textContent = gbp(calc.targetRaiseGbp);
    els.modalSheetBufferChip.textContent = bufferChipText;
    els.modalSheetEdgeChip.textContent = edgeChipText;

    els.modalStatusPill.className = "status-badge";
    if (calc.status === "ON_TRACK") {
      els.modalStatusPill.classList.add("is-ok");
      els.modalStatusPill.textContent = "ON TRACK · +" + calc.deltaDays + "D SPARE";
    } else if (calc.status === "TIGHT") {
      els.modalStatusPill.classList.add("is-tight");
      els.modalStatusPill.textContent = "TIGHT · " + calc.deltaDays + "D SLACK";
    } else {
      els.modalStatusPill.classList.add("is-risk");
      els.modalStatusPill.textContent = "AT RISK · " + Math.abs(calc.deltaDays) + "D OVER";
    }

    els.modalSpeedPill.textContent = alreadyFast
      ? "At or below our model estimate"
      : "With Odin: ~" + calc.daysSaved + "d faster";

    if (calc.deltaDays < 0) {
      const over = Math.abs(calc.deltaDays);
      els.trackerModalTitle.textContent =
        "Protect this " + gbp(calc.targetRaiseGbp) + " close: " + over + "d past your deadline";
      els.trackerModalSub.textContent = alreadyFast
        ? "Get the live Close-Risk Excel/Sheets tracker to chase KYC & wires by Day " +
          calc.wireCutoffDay +
          " and hold " +
          calc.extraLpsNeeded +
          " backup seats."
        : "Your tracker flags late KYC/wires before Day " +
          calc.wireCutoffDay +
          " and maps how you save ~" +
          calc.daysSaved +
          " days with Odin.";
    } else if (calc.deltaDays <= 2) {
      els.trackerModalTitle.textContent =
        "Don't lose this " + gbp(calc.targetRaiseGbp) + " close to slow KYC & wires";
      els.trackerModalSub.textContent = alreadyFast
        ? "With only " +
          calc.deltaDays +
          "d of slack, lock Day " +
          calc.wireCutoffDay +
          " wire cut-offs and hold +" +
          calc.extraLpsNeeded +
          " standby LPs in one live Excel/Sheets tracker."
        : "With only " +
          calc.deltaDays +
          "d of slack, see which LPs must clear by Day " +
          calc.wireCutoffDay +
          " and how you save ~" +
          calc.daysSaved +
          " days with Odin.";
    } else {
      els.trackerModalTitle.textContent =
        "Lock in your " + gbp(calc.targetRaiseGbp) + " close before LPs slip";
      els.trackerModalSub.textContent = alreadyFast
        ? "Download your pre-filled Excel/Sheets close-risk tracker with " +
          calc.extraLpsNeeded +
          " standby buffer seats and live shortfall formulas."
        : "Lock Day " +
          calc.wireCutoffDay +
          " cut-offs, hold +" +
          calc.extraLpsNeeded +
          " backup LPs, and keep a ~" +
          calc.daysSaved +
          "d speed edge with Odin ready in one sheet.";
    }
  }

  function formatVerdictHeadline(calc) {
    if (calc.deltaDays < 0) {
      const over = Math.abs(calc.deltaDays);
      return {
        text: over === 1 ? "1 day over your close" : over + " days over your close",
        cls: "is-risk",
      };
    }
    if (calc.deltaDays === 0) {
      return { text: "Closing on your exact cut-off day", cls: "is-tight" };
    }
    if (calc.deltaDays <= 2) {
      return {
        text:
          calc.deltaDays === 1
            ? "You're 1 day from missing your close"
            : "You're " + calc.deltaDays + " days from missing your close",
        cls: "is-tight",
      };
    }
    return { text: "On track with +" + calc.deltaDays + " days spare", cls: "is-ok" };
  }

  function render() {
    const inputs = readInputs();

    paintSliderTrack(els.targetRaise);
    paintSliderTrack(els.founderDeadline);
    paintSliderTrack(els.committedLps);

    const calc = Engine.calculateScenario(inputs);
    state.lastInputs = inputs;
    state.lastCalc = calc;

    els.targetRaiseVal.textContent = gbp(calc.targetRaiseGbp);
    els.founderDeadlineVal.textContent = calc.founderDeadlineDays + "d";
    els.committedLpsVal.textContent = calc.committedLps + " LPs";
    els.sub100kWarning.classList.toggle("hidden", !calc.sub100kDrag);
    els.lastCloseBadge.textContent = calc.usingLastClose
      ? "Replacing DIY (" + calc.lastCloseDays + "d)"
      : "Model default";

    // Body ambient glow & status pill
    document.body.classList.remove("state-ok", "state-tight", "state-risk");
    els.statusPill.classList.remove("is-ok", "is-tight", "is-risk");
    if (calc.status === "ON_TRACK") {
      document.body.classList.add("state-ok");
      els.statusPill.classList.add("is-ok");
      els.statusPill.textContent = "ON TRACK · +" + calc.deltaDays + "D SPARE";
    } else if (calc.status === "TIGHT") {
      document.body.classList.add("state-tight");
      els.statusPill.classList.add("is-tight");
      els.statusPill.textContent = "TIGHT · " + calc.deltaDays + "D SLACK";
    } else {
      document.body.classList.add("state-risk");
      els.statusPill.classList.add("is-risk");
      els.statusPill.textContent = "AT RISK · " + Math.abs(calc.deltaDays) + "D OVER";
    }

    const alreadyFast = calc.usingLastClose && calc.manualTotal <= calc.platformTotal;
    els.daysSavedPill.textContent = alreadyFast
      ? "At or below our model estimate"
      : inputs.workflowMode === "platform"
      ? "With Odin (" + calc.daysSaved + "d saved vs DIY)"
      : calc.usingLastClose
      ? "With Odin: ~" + calc.daysSaved + "d faster vs last close"
      : "With Odin: ~" + calc.daysSaved + "d faster";

    // Primary 5-second timing headline
    const verdict = formatVerdictHeadline(calc);
    els.heroVerdictHeadline.textContent = verdict.text;
    els.heroVerdictHeadline.className = "ledger-total verdict-headline " + verdict.cls;

    // 3-Metric Strip (instant live updates on slider input)
    els.requiredSoftVal.textContent = gbp(calc.requiredSoftCommitsGbp);
    els.requiredSoftSub.textContent =
      "+" + gbp(calc.bufferGbp) + " · +" + calc.extraLpsNeeded + " backup (" + calc.dropOffPct + "% drop)";

    const payerText =
      inputs.feePayer === "syndicate_lead"
        ? "Lead covers"
        : inputs.feePayer === "investee_netted"
        ? "Investee nets"
        : "LPs pro-rata";
    els.odinFeeImpactVal.textContent = gbp(calc.odinFeeGbp);
    els.odinFeeImpactSub.textContent =
      calc.odinFeePctOfRaise.toFixed(2) + "% · " + payerText;

    if (alreadyFast) {
      els.daysReclaimedVal.textContent = "Already fast";
      els.daysReclaimedSub.textContent = "You're already at or below our model estimate";
    } else {
      els.daysReclaimedVal.textContent = "Save ~" + calc.daysSaved + " days";
      els.daysReclaimedSub.textContent =
        calc.manualTotal +
        (calc.usingLastClose ? "d last close" : "d DIY") +
        " → " +
        calc.platformTotal +
        "d with Odin";
    }

    const maxSpeedDays = Math.max(calc.manualTotal, calc.platformTotal, 1);
    const diyBarPct = Math.max(14, Math.min(100, Math.round((calc.manualTotal / maxSpeedDays) * 100)));
    const odinBarPct = Math.max(14, Math.min(100, Math.round((calc.platformTotal / maxSpeedDays) * 100)));
    els.speedMiniDiyBar.style.width = diyBarPct + "%";
    els.speedMiniOdinBar.style.width = odinBarPct + "%";
    els.speedMiniDiyLbl.textContent =
      (calc.usingLastClose ? "Last " : "DIY ") + calc.manualTotal + "d";
    els.speedMiniOdinLbl.textContent = "Odin* " + calc.platformTotal + "d";

    // Visuals, Summary, Stage Comparison & CSV Preview
    renderRunbook(inputs, calc);
    renderTrackerPreview(inputs, calc);

    if (calc.hasAltQuote) {
      const diff = calc.altQuoteGbp - calc.odinFeeGbp;
      els.rowFeeKey.textContent = "Odin vs your quote";
      els.rowFeeVal.innerHTML =
        gbp(calc.odinFeeGbp) +
        " vs " +
        gbp(calc.altQuoteGbp) +
        ' <span class="base-tag">' +
        (diff >= 0 ? "Save " + gbp(diff) : "+" + gbp(Math.abs(diff))) +
        "</span>";
    } else {
      els.rowFeeKey.textContent = "Fee per LP seat";
      const perSeatText =
        inputs.feePayer === "lps_pro_rata"
          ? "~" + gbp(calc.feePerLpGbp) + " / LP"
          : "£0 / LP (" + payerText + ")";
      els.rowFeeVal.innerHTML =
        perSeatText + ' <span class="base-tag">' + escapeHtml(calc.feeTag) + "</span>";
    }
  }

  function applyPreset(key) {
    const p = Engine.PRESETS[key];
    if (!p) return;
    state.dropOffPct = p.dropOffPct;
    state.currencyMix = p.currencyMix;
    state.workflowMode = p.workflowMode;

    els.targetRaise.value = p.targetRaiseGbp;
    els.founderDeadline.value = p.founderDeadlineDays;
    els.committedLps.value = p.committedLps;
    els.lastCloseDays.value = p.lastCloseDays;
    els.lpProfile.value = p.lpProfile;
    els.dealType.value = p.dealType;
    els.altQuoteGbp.value = p.altQuoteGbp;
    els.feePayer.value = p.feePayer;

    setActiveSegment(els.presetBtns, "preset", key);
    setActiveSegment(els.dropOffBtns, "dropoff", p.dropOffPct, els.dropOffSegments);
    setActiveSegment(els.currencyBtns, "currency", p.currencyMix, els.currencySegments);
    setActiveSegment(els.workflowBtns, "workflow", p.workflowMode, els.workflowSegments);
    render();
  }

  // Linear Cursor Spotlight tracking
  document.querySelectorAll(".spotlight-card").forEach(function (card) {
    card.addEventListener("mousemove", function (e) {
      const rect = card.getBoundingClientRect();
      card.style.setProperty("--mx", e.clientX - rect.left + "px");
      card.style.setProperty("--my", e.clientY - rect.top + "px");
    });
  });

  function openTrackerModal(focusEmail) {
    state.autoPopupShown = true;
    if (state.lastInputs && state.lastCalc) {
      renderTrackerPreview(state.lastInputs, state.lastCalc);
    }
    if (!els.trackerModal.open) {
      els.trackerModal.showModal();
    }
    if (focusEmail === true) {
      setTimeout(function () {
        els.modalLeadEmail.focus({ preventScroll: true });
      }, 80);
    } else if (document.activeElement === els.modalLeadEmail) {
      els.modalLeadEmail.blur();
    }
  }

  function closeTrackerModal() {
    state.modalDismissed = true;
    state.autoPopupShown = true;
    if (els.trackerModal.open) {
      els.trackerModal.close();
    }
  }

  function isElementInViewport(el, marginPx) {
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    const m = marginPx || 0;
    return rect.top < window.innerHeight - m && rect.bottom > m;
  }

  function maybeTriggerAutoPopup() {
    if (
      !state.hasInteracted ||
      state.autoPopupShown ||
      state.modalDismissed ||
      state.unlocked ||
      els.trackerModal.open ||
      els.archModal.open
    ) {
      return;
    }
    const stageRect = els.copilotSection.getBoundingClientRect();
    const reachedStages = stageRect.top <= window.innerHeight * 0.72 && stageRect.bottom > 0;
    const formVisible = isElementInViewport(els.leadForm, 20);
    if (reachedStages && !formVisible) {
      openTrackerModal(false);
    }
  }

  function markUserInteracted() {
    state.hasInteracted = true;
    maybeTriggerAutoPopup();
  }

  // Event bindings
  els.presetBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      applyPreset(btn.dataset.preset);
      markUserInteracted();
    });
  });

  els.dropOffBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      state.dropOffPct = Number(btn.dataset.dropoff);
      setActiveSegment(els.dropOffBtns, "dropoff", state.dropOffPct, els.dropOffSegments);
      render();
      markUserInteracted();
    });
  });

  els.currencyBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      state.currencyMix = btn.dataset.currency;
      setActiveSegment(els.currencyBtns, "currency", state.currencyMix, els.currencySegments);
      render();
      markUserInteracted();
    });
  });

  els.workflowBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      state.workflowMode = btn.dataset.workflow;
      setActiveSegment(els.workflowBtns, "workflow", state.workflowMode, els.workflowSegments);
      render();
      markUserInteracted();
    });
  });

  [
    els.targetRaise,
    els.founderDeadline,
    els.committedLps,
    els.lastCloseDays,
    els.lpProfile,
    els.dealType,
    els.altQuoteGbp,
    els.feePayer,
  ].forEach(function (el) {
    el.addEventListener("input", function () {
      render();
      markUserInteracted();
    });
    el.addEventListener("change", function () {
      render();
      markUserInteracted();
    });
  });

  window.addEventListener("scroll", maybeTriggerAutoPopup, { passive: true });

  els.jumpToRunbookBtn.addEventListener("click", function () {
    openTrackerModal(true);
  });

  els.openTrackerFromStagesBtn.addEventListener("click", function () {
    openTrackerModal(true);
  });

  els.closeTrackerModalBtn.addEventListener("click", closeTrackerModal);

  els.trackerModal.addEventListener("click", function (e) {
    if (e.target === els.trackerModal) {
      closeTrackerModal();
    }
  });

  els.trackerModal.addEventListener("cancel", function () {
    state.modalDismissed = true;
    state.autoPopupShown = true;
  });

  function readUtmAttribution() {
    const params = new URLSearchParams(window.location.search || "");
    return {
      utm_source: params.get("utm_source") || "direct",
      utm_medium: params.get("utm_medium") || "none",
      utm_campaign: params.get("utm_campaign") || "none",
    };
  }

  function triggerCsvDownload(silent) {
    const bytes = Engine.buildClosingTrackerXlsx(state.lastInputs, state.lastCalc);
    const blob = new Blob([bytes], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "spv-closing-tracker.xlsx";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    if (!silent) {
      showToast("Downloaded spv-closing-tracker.xlsx");
    }
  }

  async function copyLaunchSpec() {
    const md = Engine.buildMarkdownBrief(state.lastInputs, state.lastCalc, state.lastRunbook);
    try {
      await navigator.clipboard.writeText(md);
      showToast("Same-Day Launch Spec copied");
    } catch (err) {
      showToast("Clipboard blocked. Use the Excel download.");
    }
  }

  async function requestLeadQualification(payload) {
    try {
      const resp = await fetch("/api/lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await resp.json();
      if (!resp.ok) {
        return { ok: false, error: data.error || "Unable to unlock closing tracker." };
      }
      return { ok: true, qualification: data.qualification };
    } catch (err) {
      return { ok: false, error: "Network error submitting form." };
    }
  }

  async function handleLeadFormSubmit(e, source) {
    e.preventDefault();
    const active = source === "modal"
      ? {
          email: els.modalLeadEmail,
          role: els.modalLeadRole,
          dealSize: els.modalLeadDealSize,
          timeline: els.modalLeadTimeline,
          submitBtn: els.modalLeadSubmitBtn,
          errorEl: els.modalLeadError,
          otherEmail: els.leadEmail,
          otherRole: els.leadRole,
          otherDealSize: els.leadDealSize,
          otherTimeline: els.leadTimeline,
        }
      : {
          email: els.leadEmail,
          role: els.leadRole,
          dealSize: els.leadDealSize,
          timeline: els.leadTimeline,
          submitBtn: els.leadSubmitBtn,
          errorEl: els.leadError,
          otherEmail: els.modalLeadEmail,
          otherRole: els.modalLeadRole,
          otherDealSize: els.modalLeadDealSize,
          otherTimeline: els.modalLeadTimeline,
        };

    els.leadError.classList.add("hidden");
    els.modalLeadError.classList.add("hidden");
    active.submitBtn.disabled = true;

    const payload = {
      email: active.email.value.trim(),
      role: active.role.value || "unknown",
      dealSize: active.dealSize.value || "unknown",
      timeline: active.timeline.value || "unknown",
      attribution: readUtmAttribution(),
      scenario: {
        targetRaiseGbp: state.lastCalc.targetRaiseGbp,
        founderDeadlineDays: state.lastCalc.founderDeadlineDays,
        committedLps: state.lastCalc.committedLps,
        currencyMix: state.lastInputs.currencyMix,
        workflowMode: state.lastInputs.workflowMode,
        riskStatus: state.lastCalc.status,
        requiredSoftCommitsGbp: state.lastCalc.requiredSoftCommitsGbp,
      },
    };

    const result = await requestLeadQualification(payload);
    if (!result.ok) {
      active.errorEl.textContent = result.error || "Unable to unlock closing tracker.";
      active.errorEl.classList.remove("hidden");
    } else {
      const wasUnlocked = state.unlocked;
      state.unlocked = true;
      state.modalDismissed = true;
      state.autoPopupShown = true;

      active.otherEmail.value = active.email.value.trim();
      active.otherRole.value = active.role.value;
      active.otherDealSize.value = active.dealSize.value;
      active.otherTimeline.value = active.timeline.value;

      els.unlockedPanel.classList.remove("hidden");
      els.modalUnlockedPanel.classList.remove("hidden");
      els.crmJsonPreview.textContent = JSON.stringify(result.qualification, null, 2);

      if (!wasUnlocked) {
        triggerCsvDownload(true);
        showToast("Closing tracker unlocked & downloaded");
      } else {
        showToast("Closing tracker updated");
      }
    }
    active.submitBtn.disabled = false;
  }

  els.leadForm.addEventListener("submit", function (e) {
    handleLeadFormSubmit(e, "inline");
  });

  els.modalLeadForm.addEventListener("submit", function (e) {
    handleLeadFormSubmit(e, "modal");
  });

  els.downloadCsvBtn.addEventListener("click", function () {
    triggerCsvDownload(false);
  });

  els.modalDownloadCsvBtn.addEventListener("click", function () {
    triggerCsvDownload(false);
  });

  els.copyBriefBtn.addEventListener("click", copyLaunchSpec);
  els.modalCopyBriefBtn.addEventListener("click", copyLaunchSpec);

  els.viewCrmPayloadBtn.addEventListener("click", function () {
    els.archModal.showModal();
  });

  els.modalViewCrmPayloadBtn.addEventListener("click", function () {
    closeTrackerModal();
    els.archModal.showModal();
  });

  els.openArchModalBtn.addEventListener("click", function () {
    els.archModal.showModal();
  });

  els.closeArchModalBtn.addEventListener("click", function () {
    els.archModal.close();
  });

  els.archModal.addEventListener("click", function (e) {
    if (e.target === els.archModal) {
      els.archModal.close();
    }
  });

  window.addEventListener("resize", positionAllGliders);

  applyPreset("uk_operator");
  requestAnimationFrame(positionAllGliders);
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(positionAllGliders);
  }
})();
