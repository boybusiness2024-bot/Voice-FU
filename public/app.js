(() => {
  const $ = (id) => document.getElementById(id);

  // State
  let currentUser = null;
  let currentUserProfile = null;
  let draftPhotoURL = '';
  let savedScripts = [];
  let clonedVoices = [];
  let profiles = [];
  let activeProfileId = 'jarvis-1.1';
  let allVoices = [];
  let filteredVoices = [];
  let selectedGender = 'all';
  let selectedAge = 'all';
  let historyItems = [];
  let sttAudioBlob = null;
  let sttAudioFilename = 'recording.webm';
  let sttAudioUrl = null;
  let mediaRecorder = null;
  let recordingChunks = [];
  let recordingStream = null;
  let recordInterval = null;
  let recordSeconds = 0;
  let micAnimFrame = null;
  let micAudioCtx = null;

  const SAMPLES = {
    my: 'မင်္ဂလာပါ။ Voice FU မှ ကြိုဆိုပါတယ်။ Jarlab Flash AI မော်ဒယ်များဖြင့် အသက်အရွယ်မျိုးစုံ၊ ခံစားချက်မျိုးစုံ နှင့် ဘာသာစကားစုံ အသံထွက်ဖတ်ပေးနိုင်ပါတယ်။',
    en: 'Welcome to Voice FU! Powered by Jarlab Flash, choose any voice age, gender, emotion, and language to generate lifelike speech.',
    jp: 'Voice FUへようこそ！Jarlab Flashの最新モデルで、自然な音声と感情表現をお楽しみください。',
  };

  const GENDER_LABELS = {
    male: 'ယောက်ျားလေး',
    female: 'မိန်းကလေး',
    other: 'အခြား',
  };

  const AGE_LABELS = {
    child: 'ကလေးလေး',
    young: 'လူငယ်',
    adult: 'လူလတ်ပိုင်း',
    elderly: 'အဘိုးကြီး / အဘွားကြီး',
  };

  const EMOTION_PRESETS = {
    neutral: { stability: 0.55, style: 0.0, speed: 1.0 },
    happy: { stability: 0.4, style: 0.45, speed: 1.05 },
    sad: { stability: 0.35, style: 0.4, speed: 0.9 },
    angry: { stability: 0.3, style: 0.65, speed: 1.08 },
    excited: { stability: 0.3, style: 0.7, speed: 1.1 },
    calm: { stability: 0.75, style: 0.15, speed: 0.92 },
    whisper: { stability: 0.6, style: 0.3, speed: 0.9 },
    storytelling: { stability: 0.45, style: 0.55, speed: 0.96 },
    news: { stability: 0.7, style: 0.2, speed: 1.02 },
  };

  function getActiveProfile() {
    return profiles.find((p) => p.id === activeProfileId) || profiles[0] || null;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  // Alerts
  function showAlert(message, type = 'error') {
    const banner = $('alertBanner');
    $('alertMessage').textContent = message;
    banner.classList.remove('hidden', 'alert-success');
    if (type === 'success') banner.classList.add('alert-success');
  }

  function hideAlert() {
    $('alertBanner').classList.add('hidden');
  }

  $('alertClose').addEventListener('click', hideAlert);

  // Status indicator
  function setStatus(state, text) {
    const badge = $('statusBadge');
    badge.classList.remove('status-loading', 'status-ok', 'status-err');
    badge.classList.add(`status-${state}`);
    $('statusText').textContent = text;
  }

  // Tabs
  function switchTab(mode) {
    const isTts = mode === 'tts';
    const isStt = mode === 'stt';
    const isClone = mode === 'clone';
    const isHistory = mode === 'history';
    $('tabTts').classList.toggle('active', isTts);
    $('tabTts').setAttribute('aria-selected', String(isTts));
    $('tabStt').classList.toggle('active', isStt);
    $('tabStt').setAttribute('aria-selected', String(isStt));
    $('tabClone')?.classList.toggle('active', isClone);
    $('tabClone')?.setAttribute('aria-selected', String(isClone));
    $('tabHistory')?.classList.toggle('active', isHistory);
    $('tabHistory')?.setAttribute('aria-selected', String(isHistory));
    $('panelTts').classList.toggle('active', isTts);
    $('panelStt').classList.toggle('active', isStt);
    $('panelClone')?.classList.toggle('active', isClone);
    $('panelHistory')?.classList.toggle('active', isHistory);
  }

  $('tabTts').addEventListener('click', () => switchTab('tts'));
  $('tabStt').addEventListener('click', () => switchTab('stt'));
  $('tabClone')?.addEventListener('click', () => switchTab('clone'));
  $('tabHistory')?.addEventListener('click', () => switchTab('history'));

  // ==================== JARVIS FLASH MODELS ====================
  async function loadProfiles() {
    try {
      const res = await fetch('/api/models');
      const data = await res.json();
      profiles = data.profiles || [];
      if (!profiles.length) {
        throw new Error('Jarlab Flash မော်ဒယ်များ မတွေ့ပါ။');
      }
      if (!profiles.some((p) => p.id === activeProfileId)) {
        activeProfileId = profiles[0].id;
      }
      renderProfileCards();
      applyActiveProfile();
    } catch (err) {
      setStatus('err', 'ချိတ်ဆက်မှု မအောင်မြင်ပါ');
      showAlert(`မော်ဒယ်များ ခေါ်ယူ၍ မရပါ: ${err.message}`);
    }
  }

  function renderProfileCards() {
    const container = $('profileCards');
    container.innerHTML = '';

    for (const p of profiles) {
      const isActive = p.id === activeProfileId;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `profile-card${isActive ? ' active' : ''}`;
      card.innerHTML = `
        <div class="profile-card-top">
          <div>
            <div class="profile-sub-badge">${escapeHtml(p.badge || 'Jarlab Flash')}</div>
            <div class="profile-name">${escapeHtml(p.name)}</div>
          </div>
          <span class="profile-pill">${isActive ? 'ရွေးချယ်ထားသည်' : 'ရွေးမည်'}</span>
        </div>
        <p class="profile-desc">${escapeHtml(p.description || '')}</p>
      `;
      card.addEventListener('click', () => {
        if (activeProfileId !== p.id) {
          activeProfileId = p.id;
          renderProfileCards();
          applyActiveProfile();
        }
      });
      container.appendChild(card);
    }
  }

  function applyActiveProfile() {
    const profile = getActiveProfile();
    if (!profile) return;

    // Populate TTS Modes
    const ttsSelect = $('ttsModeSelect');
    ttsSelect.innerHTML = '';
    for (const m of profile.ttsModes || []) {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = m.label;
      ttsSelect.appendChild(opt);
    }

    // Populate STT Modes
    const sttSelect = $('sttModeSelect');
    sttSelect.innerHTML = '';
    for (const m of profile.sttModes || []) {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = m.label;
      sttSelect.appendChild(opt);
    }

    $('fineTuneSliders').classList.toggle('hidden', !profile.supportsSliders);
    loadVoices();
  }

  // ==================== VOICES, GENDER, AGE & EMOTION ====================
  async function loadVoices() {
    const profile = getActiveProfile();
    if (!profile) return;

    setStatus('loading', `${profile.name} ချိတ်ဆက်နေသည်...`);
    hideAlert();
    const select = $('voiceSelect');
    select.innerHTML = '<option value="">အသံများ ခေါ်ယူနေသည်...</option>';
    $('previewVoiceBtn').disabled = true;

    try {
      const res = await fetch(`/api/voices?profile=${encodeURIComponent(profile.id)}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }

      allVoices = data.voices || [];
      if (!allVoices.length) {
        select.innerHTML = '<option value="">အသံများ မတွေ့ပါ</option>';
        setStatus('err', 'အသံစာရင်း မတွေ့ပါ');
        return;
      }

      applyVoiceFilters();
      setStatus('ok', `${profile.name} • အသင့်ဖြစ်ပြီ`);
    } catch (err) {
      select.innerHTML = '<option value="">ချိတ်ဆက်မှု မအောင်မြင်ပါ</option>';
      setStatus('err', 'ချိတ်ဆက်မှု မအောင်မြင်ပါ');
      showAlert(`${profile.name} အသံစာရင်း ခေါ်ယူ၍ မရပါ: ${err.message}`);
    }
  }

  function applyVoiceFilters() {
    const select = $('voiceSelect');
    let matches = allVoices.filter((v) => {
      const gOk = selectedGender === 'all' || v.gender === selectedGender;
      const aOk = selectedAge === 'all' || v.age === selectedAge;
      return gOk && aOk;
    });

    // If strict filter has 0 matches (e.g. Jarvis 1.0 may not have child voices), relax age first then fallback to all
    let fallbackNote = '';
    if (!matches.length && selectedGender !== 'all') {
      matches = allVoices.filter((v) => v.gender === selectedGender);
      if (matches.length) {
        fallbackNote = ' (အနီးစပ်ဆုံး အသံများ)';
      }
    }
    if (!matches.length) {
      matches = allVoices;
      fallbackNote = ' (ရရှိနိုင်သော အသံအားလုံး)';
    }

    filteredVoices = matches;
    select.innerHTML = '';

    const voiceLabel = document.querySelector('label[for="voiceSelect"]');
    if (voiceLabel) {
      voiceLabel.textContent = `အသံ ရွေးချယ်ပါ (Voice — ${filteredVoices.length} မျိုး)`;
    }

    for (const cv of clonedVoices) {
      const opt = document.createElement('option');
      opt.value = cv.voice_id;
      opt.textContent = `🎙 ${cv.name} (My Cloned Voice)`;
      select.appendChild(opt);
    }

    for (const v of filteredVoices) {
      const opt = document.createElement('option');
      opt.value = v.voice_id;
      const gLabel = GENDER_LABELS[v.gender] || '';
      const aLabel = AGE_LABELS[v.age] || '';
      const suffix = v.name.includes('(') ? '' : (gLabel || aLabel ? ` (${[gLabel, aLabel].filter(Boolean).join(' • ')})` : '');
      opt.textContent = `${v.name}${suffix}${fallbackNote}`;
      select.appendChild(opt);
    }

    updateVoiceMeta();
    updateQuickSettingsSummary();
  }

  function updateVoiceMeta() {
    const voiceId = $('voiceSelect').value;
    const voice = filteredVoices.find((v) => v.voice_id === voiceId) || allVoices.find((v) => v.voice_id === voiceId);
    const meta = $('voiceMeta');
    meta.innerHTML = '';
    $('previewVoiceBtn').disabled = !(voice && voice.preview_url);

    if (!voice) return;
    const tags = [
      GENDER_LABELS[voice.gender],
      AGE_LABELS[voice.age],
      voice.labels?.accent,
      voice.labels?.style,
    ].filter(Boolean);

    const uniqueTags = [...new Set(tags)];
    for (const t of uniqueTags) {
      const span = document.createElement('span');
      span.className = 'meta-tag';
      span.textContent = t;
      meta.appendChild(span);
    }
  }

  // Gender filter clicks
  $('genderFilterGroup').querySelectorAll('.filter-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedGender = btn.dataset.gender;
      $('genderFilterGroup').querySelectorAll('.filter-pill').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      applyVoiceFilters();
    });
  });

  // Age filter clicks
  $('ageFilterGroup').querySelectorAll('.filter-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedAge = btn.dataset.age;
      $('ageFilterGroup').querySelectorAll('.filter-pill').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      applyVoiceFilters();
    });
  });

  // Emotion change updates sliders smoothly for Jarvis 1.0 as well
  $('emotionSelect').addEventListener('change', () => {
    const preset = EMOTION_PRESETS[$('emotionSelect').value] || EMOTION_PRESETS.neutral;
    $('stabilitySlider').value = String(preset.stability);
    $('stabilityValue').textContent = preset.stability.toFixed(2);
    $('styleSlider').value = String(preset.style);
    $('styleValue').textContent = preset.style.toFixed(2);
    $('speedSlider').value = String(preset.speed);
    $('speedValue').textContent = `${preset.speed.toFixed(2)}x`;
    updateQuickSettingsSummary();
  });

  $('voiceSelect').addEventListener('change', () => {
    updateVoiceMeta();
    updateQuickSettingsSummary();
  });
  $('refreshVoicesBtn').addEventListener('click', loadVoices);

  $('previewVoiceBtn').addEventListener('click', () => {
    const voice = allVoices.find((v) => v.voice_id === $('voiceSelect').value);
    if (!voice?.preview_url) return;
    const audio = $('voicePreviewAudio');
    audio.src = voice.preview_url;
    audio.play().catch(() => {});
  });

  // Sliders
  const bindSlider = (sliderId, valId, fmt, onChange) => {
    const el = $(sliderId);
    const out = $(valId);
    el.addEventListener('input', () => {
      const n = Number(el.value);
      out.textContent = fmt(n);
      if (onChange) onChange(n);
    });
  };
  bindSlider('speedSlider', 'speedValue', (n) => `${n.toFixed(2)}x`, () => {
    syncSpeedPresetPills();
    applyLiveAudioEffects();
  });
  bindSlider('bassSlider', 'bassValue', (n) => `${n > 0 ? '+' : ''}${n} dB`, applyLiveAudioEffects);
  bindSlider('trebleSlider', 'trebleValue', (n) => `${n > 0 ? '+' : ''}${n} dB`, applyLiveAudioEffects);
  bindSlider('echoSlider', 'echoValue', (n) => `${n}%`, applyLiveAudioEffects);
  bindSlider('reverbSlider', 'reverbValue', (n) => `${n}%`, applyLiveAudioEffects);
  bindSlider('stabilitySlider', 'stabilityValue', (n) => n.toFixed(2));
  bindSlider('similaritySlider', 'similarityValue', (n) => n.toFixed(2));
  bindSlider('styleSlider', 'styleValue', (n) => n.toFixed(2));

  // Speed Preset Pills
  function syncSpeedPresetPills() {
    const val = Number($('speedSlider').value);
    $('speedPresetGroup').querySelectorAll('.filter-pill').forEach((b) => {
      b.classList.toggle('active', Math.abs(Number(b.dataset.speed) - val) < 0.01);
    });
  }

  $('speedPresetGroup').querySelectorAll('.filter-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      const spd = Number(btn.dataset.speed);
      $('speedSlider').value = String(spd);
      $('speedValue').textContent = `${spd.toFixed(2)}x`;
      syncSpeedPresetPills();
      applyLiveAudioEffects();
    });
  });

  // Audio Effect Presets
  const EFFECT_PRESETS = {
    none: { bass: 0, treble: 0, echo: 0, reverb: 0, speed: 1.0, preservePitch: true, radio: false, robot: false },
    studio: { bass: 4, treble: 5, echo: 0, reverb: 10, speed: 1.0, preservePitch: true, radio: false, robot: false },
    echo: { bass: 1, treble: 2, echo: 50, reverb: 15, speed: 1.0, preservePitch: true, radio: false, robot: false },
    reverb: { bass: 2, treble: 2, echo: 15, reverb: 60, speed: 1.0, preservePitch: true, radio: false, robot: false },
    radio: { bass: -8, treble: 6, echo: 0, reverb: 5, speed: 1.0, preservePitch: true, radio: true, robot: false },
    deep: { bass: 10, treble: -4, echo: 10, reverb: 20, speed: 0.85, preservePitch: false, radio: false, robot: false },
    robot: { bass: 2, treble: 6, echo: 25, reverb: 15, speed: 1.0, preservePitch: true, radio: false, robot: true },
    chipmunk: { bass: -4, treble: 6, echo: 0, reverb: 5, speed: 1.35, preservePitch: false, radio: false, robot: false },
  };

  function getCurrentEffectsState() {
    const presetKey = $('effectPresetSelect').value || 'none';
    const base = EFFECT_PRESETS[presetKey] || EFFECT_PRESETS.none;
    return {
      preset: presetKey,
      speed: Number($('speedSlider').value) || 1.0,
      bass: Number($('bassSlider').value) || 0,
      treble: Number($('trebleSlider').value) || 0,
      echo: (Number($('echoSlider').value) || 0) / 100,
      reverb: (Number($('reverbSlider').value) || 0) / 100,
      preservePitch: base.preservePitch,
      radio: base.radio,
      robot: base.robot,
    };
  }

  function hasActiveEffects(fx) {
    return (
      Math.abs(fx.speed - 1.0) > 0.01 ||
      fx.bass !== 0 ||
      fx.treble !== 0 ||
      fx.echo > 0 ||
      fx.reverb > 0 ||
      fx.radio ||
      fx.robot
    );
  }

  $('effectPresetSelect').addEventListener('change', () => {
    const p = EFFECT_PRESETS[$('effectPresetSelect').value] || EFFECT_PRESETS.none;
    $('bassSlider').value = String(p.bass);
    $('bassValue').textContent = `${p.bass > 0 ? '+' : ''}${p.bass} dB`;
    $('trebleSlider').value = String(p.treble);
    $('trebleValue').textContent = `${p.treble > 0 ? '+' : ''}${p.treble} dB`;
    $('echoSlider').value = String(p.echo);
    $('echoValue').textContent = `${p.echo}%`;
    $('reverbSlider').value = String(p.reverb);
    $('reverbValue').textContent = `${p.reverb}%`;
    $('speedSlider').value = String(p.speed);
    $('speedValue').textContent = `${p.speed.toFixed(2)}x`;
    syncSpeedPresetPills();
    applyLiveAudioEffects();
  });

  $('resetEffectsBtn').addEventListener('click', () => {
    $('effectPresetSelect').value = 'none';
    $('effectPresetSelect').dispatchEvent(new Event('change'));
  });

  // Textarea helpers
  function updateCharCount() {
    const len = $('ttsText').value.length;
    $('charCount').textContent = `${len.toLocaleString()} / 5,000 စာလုံး`;
  }
  $('ttsText').addEventListener('input', updateCharCount);

  document.querySelectorAll('[data-sample]').forEach((btn) => {
    btn.addEventListener('click', () => {
      $('ttsText').value = SAMPLES[btn.dataset.sample] || '';
      updateCharCount();
      $('ttsText').focus();
    });
  });

  $('clearTtsBtn').addEventListener('click', () => {
    $('ttsText').value = '';
    updateCharCount();
  });

  // Waveform visualizer
  function drawStaticBars(canvas) {
    const ctx = canvas.getContext('2d');
    const w = (canvas.width = canvas.clientWidth || 600);
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const bars = 48;
    const gap = w / bars;
    for (let i = 0; i < bars; i++) {
      const amp = 8 + Math.sin(i * 0.45) * 14 + Math.cos(i * 0.9) * 10;
      const barH = Math.max(6, Math.abs(amp));
      ctx.fillStyle = 'rgba(99, 102, 241, 0.55)';
      ctx.fillRect(i * gap + 2, (h - barH) / 2, Math.max(2, gap - 4), barH);
    }
  }

  // ==================== WEB AUDIO EFFECTS GRAPH + WAV EXPORT ====================
  let ttsAudioCtx = null;
  let ttsAnalyser = null;
  let ttsSourceConnected = false;
  let fxNodes = null;
  let currentAudioBlob = null;
  let currentAudioExt = 'wav';

  function createImpulseResponse(ctx, duration = 1.8, decay = 2.4) {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * duration);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    return buf;
  }

  function buildEffectsChain(ctx, sourceNode, destinationNode, fx) {
    const bass = ctx.createBiquadFilter();
    bass.type = 'lowshelf';
    bass.frequency.value = 220;
    bass.gain.value = fx.bass;

    const treble = ctx.createBiquadFilter();
    treble.type = 'highshelf';
    treble.frequency.value = 3200;
    treble.gain.value = fx.treble;

    // Radio bandpass filter (bypassed when fx.radio is false via dry/wet)
    const radioBand = ctx.createBiquadFilter();
    radioBand.type = 'bandpass';
    radioBand.frequency.value = 1400;
    radioBand.Q.value = 1.8;

    const radioDry = ctx.createGain();
    const radioWet = ctx.createGain();
    radioDry.gain.value = fx.radio ? 0 : 1;
    radioWet.gain.value = fx.radio ? 1.5 : 0;

    // Robot short metallic comb delay
    const robotDelay = ctx.createDelay(0.1);
    robotDelay.delayTime.value = 0.018;
    const robotFeedback = ctx.createGain();
    robotFeedback.gain.value = fx.robot ? 0.65 : 0;
    const robotWet = ctx.createGain();
    robotWet.gain.value = fx.robot ? 0.65 : 0;

    // Echo delay
    const echoDelay = ctx.createDelay(1.0);
    echoDelay.delayTime.value = 0.28;
    const echoFeedback = ctx.createGain();
    echoFeedback.gain.value = Math.min(0.65, fx.echo * 0.7);
    const echoWet = ctx.createGain();
    echoWet.gain.value = fx.echo * 0.75;

    // Reverb convolver
    const convolver = ctx.createConvolver();
    convolver.buffer = createImpulseResponse(ctx, 1.8, 2.5);
    const reverbWet = ctx.createGain();
    reverbWet.gain.value = fx.reverb * 0.85;

    const postEq = ctx.createGain();
    const master = ctx.createGain();

    // Wire EQ -> Radio/Dry -> postEq
    sourceNode.connect(bass);
    bass.connect(treble);
    treble.connect(radioDry);
    treble.connect(radioBand);
    radioBand.connect(radioWet);
    radioDry.connect(postEq);
    radioWet.connect(postEq);

    // Dry path
    postEq.connect(master);

    // Robot comb path
    postEq.connect(robotDelay);
    robotDelay.connect(robotFeedback);
    robotFeedback.connect(robotDelay);
    robotDelay.connect(robotWet);
    robotWet.connect(master);

    // Echo path
    postEq.connect(echoDelay);
    echoDelay.connect(echoFeedback);
    echoFeedback.connect(echoDelay);
    echoDelay.connect(echoWet);
    echoWet.connect(master);

    // Reverb path
    postEq.connect(convolver);
    convolver.connect(reverbWet);
    reverbWet.connect(master);

    master.connect(destinationNode);

    return { bass, treble, radioDry, radioWet, robotFeedback, robotWet, echoFeedback, echoWet, reverbWet };
  }

  function applyLiveAudioEffects() {
    const fx = getCurrentEffectsState();
    const audio = $('ttsAudio');
    if (audio) {
      audio.playbackRate = fx.speed;
      if ('preservesPitch' in audio) audio.preservesPitch = fx.preservePitch;
      else if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = fx.preservePitch;
      else if ('mozPreservesPitch' in audio) audio.mozPreservesPitch = fx.preservePitch;
    }
    if (fxNodes) {
      fxNodes.bass.gain.value = fx.bass;
      fxNodes.treble.gain.value = fx.treble;
      fxNodes.radioDry.gain.value = fx.radio ? 0 : 1;
      fxNodes.radioWet.gain.value = fx.radio ? 1.5 : 0;
      fxNodes.robotFeedback.gain.value = fx.robot ? 0.65 : 0;
      fxNodes.robotWet.gain.value = fx.robot ? 0.65 : 0;
      fxNodes.echoFeedback.gain.value = Math.min(0.65, fx.echo * 0.7);
      fxNodes.echoWet.gain.value = fx.echo * 0.75;
      fxNodes.reverbWet.gain.value = fx.reverb * 0.85;
    }
    $('downloadTtsLabel').textContent = hasActiveEffects(fx)
      ? 'Effect ပါ WAV ဒေါင်းလုဒ်'
      : `${currentAudioExt.toUpperCase()} ဒေါင်းလုဒ်`;
    updateQuickSettingsSummary();
  }

  function audioBufferToWavBlob(audioBuffer) {
    const numCh = audioBuffer.numberOfChannels;
    const sampleRate = audioBuffer.sampleRate;
    const length = audioBuffer.length;
    const bytesPerSample = 2;
    const blockAlign = numCh * bytesPerSample;
    const dataSize = length * blockAlign;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);

    const writeStr = (offset, str) => {
      for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    };
    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + dataSize, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, numCh, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * blockAlign, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, dataSize, true);

    const channels = [];
    for (let ch = 0; ch < numCh; ch++) channels.push(audioBuffer.getChannelData(ch));
    let offset = 44;
    for (let i = 0; i < length; i++) {
      for (let ch = 0; ch < numCh; ch++) {
        const sample = Math.max(-1, Math.min(1, channels[ch][i]));
        view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
        offset += 2;
      }
    }
    return new Blob([buffer], { type: 'audio/wav' });
  }

  async function renderBlobWithEffects(blob, fx) {
    const arrayBuf = await blob.arrayBuffer();
    const decodeCtx = new (window.AudioContext || window.webkitAudioContext)();
    const decoded = await decodeCtx.decodeAudioData(arrayBuf.slice(0));
    decodeCtx.close().catch(() => {});

    const tailSeconds = fx.reverb > 0 || fx.echo > 0 ? 1.5 : 0.1;
    const outDuration = decoded.duration / fx.speed + tailSeconds;
    const offline = new OfflineAudioContext(
      decoded.numberOfChannels,
      Math.ceil(outDuration * decoded.sampleRate),
      decoded.sampleRate
    );
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.playbackRate.value = fx.speed;
    buildEffectsChain(offline, src, offline.destination, fx);
    src.start(0);
    const rendered = await offline.startRendering();
    return audioBufferToWavBlob(rendered);
  }

  function setupTtsVisualizer() {
    const audio = $('ttsAudio');
    const canvas = $('ttsVisualizer');
    drawStaticBars(canvas);

    audio.addEventListener('play', () => {
      if (!ttsSourceConnected) {
        try {
          ttsAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
          const src = ttsAudioCtx.createMediaElementSource(audio);
          ttsAnalyser = ttsAudioCtx.createAnalyser();
          ttsAnalyser.fftSize = 128;
          fxNodes = buildEffectsChain(ttsAudioCtx, src, ttsAnalyser, getCurrentEffectsState());
          ttsAnalyser.connect(ttsAudioCtx.destination);
          ttsSourceConnected = true;
        } catch {
          return;
        }
      }
      if (ttsAudioCtx?.state === 'suspended') {
        ttsAudioCtx.resume();
      }
      applyLiveAudioEffects();
      renderTtsBars();
    });
  }

  $('downloadTtsBtn').addEventListener('click', async () => {
    if (!currentAudioBlob) return;
    const fx = getCurrentEffectsState();
    const btn = $('downloadTtsBtn');
    btn.disabled = true;
    try {
      let outBlob = currentAudioBlob;
      let ext = currentAudioExt;
      if (hasActiveEffects(fx)) {
        $('downloadTtsLabel').textContent = 'Effect ပြုပြင်နေသည်...';
        outBlob = await renderBlobWithEffects(currentAudioBlob, fx);
        ext = 'wav';
      }
      const dlUrl = URL.createObjectURL(outBlob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = `voice-fu-${Date.now()}.${ext}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(dlUrl), 3000);
    } catch {
      // Fallback to direct original blob download
      const dlUrl = URL.createObjectURL(currentAudioBlob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = `voice-fu-${Date.now()}.${currentAudioExt}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(dlUrl), 3000);
    } finally {
      btn.disabled = false;
      applyLiveAudioEffects();
    }
  });

  function renderTtsBars() {
    const audio = $('ttsAudio');
    const canvas = $('ttsVisualizer');
    if (!ttsAnalyser || audio.paused || audio.ended) return;

    const ctx = canvas.getContext('2d');
    const w = (canvas.width = canvas.clientWidth || 600);
    const h = canvas.height;
    const data = new Uint8Array(ttsAnalyser.frequencyBinCount);
    ttsAnalyser.getByteFrequencyData(data);

    ctx.clearRect(0, 0, w, h);
    const bars = 48;
    const step = w / bars;
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#6366f1');
    grad.addColorStop(1, '#06b6d4');
    ctx.fillStyle = grad;

    for (let i = 0; i < bars; i++) {
      const val = data[i % data.length] / 255;
      const barH = Math.max(4, val * (h - 10));
      ctx.fillRect(i * step + 2, (h - barH) / 2, Math.max(2, step - 4), barH);
    }
    requestAnimationFrame(renderTtsBars);
  }

  setupTtsVisualizer();

  // ==================== 1% -> 100% PROGRESS CONTROLLER ====================
  function createProgressController(prefix, stages) {
    let timer = null;
    let current = 0;

    const setUI = (pct, label, activeStage, isDone = false) => {
      current = pct;
      $(`${prefix}ProgressPercent`).textContent = `${pct}%`;
      $(`${prefix}ProgressFill`).style.width = `${pct}%`;
      $(`${prefix}ProgressStep`).textContent = label;

      const stageEls = $(`${prefix}ProgressStages`).querySelectorAll('.stage-dot');
      stageEls.forEach((el) => {
        const s = Number(el.dataset.stage);
        el.classList.remove('active', 'done');
        if (isDone || s < activeStage) {
          el.classList.add('done');
        } else if (s === activeStage) {
          el.classList.add('active');
        }
      });
    };

    return {
      start() {
        clearInterval(timer);
        $(`${prefix}ProgressBox`).classList.remove('hidden');
        setUI(1, stages[0].label, 1, false);

        timer = setInterval(() => {
          let next = current;
          if (current < 20) next = current + 4;
          else if (current < 45) next = current + 3;
          else if (current < 75) next = current + 2;
          else if (current < 94) next = current + 1;
          else return;

          const stageObj =
            next < 22 ? stages[0]
              : next < 48 ? stages[1]
                : next < 88 ? stages[2]
                  : stages[3];
          setUI(next, stageObj.label, stageObj.stage, false);
        }, 260);
      },
      finish() {
        clearInterval(timer);
        setUI(100, stages[4].label, 4, true);
        setTimeout(() => {
          $(`${prefix}ProgressBox`).classList.add('hidden');
        }, 1800);
      },
      fail() {
        clearInterval(timer);
        $(`${prefix}ProgressBox`).classList.add('hidden');
      },
    };
  }

  const ttsProgress = createProgressController('tts', [
    { stage: 1, label: 'စာသား နှင့် ဘာသာစကား စစ်ဆေးနေသည်...' },
    { stage: 2, label: 'ဘာသာပြန် နှင့် အသံနေအသံထား ပြင်ဆင်နေသည်...' },
    { stage: 3, label: 'Jarlab Flash AI ဖြင့် အသံဖိုင် ဖန်တီးနေသည်...' },
    { stage: 3, label: 'အသံဖိုင် အရည်အသွေး စစ်ဆေးနေသည်...' },
    { stage: 4, label: 'အသံဖိုင် ဖန်တီးမှု ၁၀၀% ပြီးဆုံးပါပြီ! ✅' },
  ]);

  const sttProgress = createProgressController('stt', [
    { stage: 1, label: 'အသံဖိုင်ကို Server သို့ ပေးပို့နေသည်...' },
    { stage: 2, label: 'အသံလှိုင်းများကို နားထောင်စစ်ဆေးနေသည်...' },
    { stage: 3, label: 'Jarlab Flash AI ဖြင့် စာသားအဖြစ် ပြောင်းနေသည်...' },
    { stage: 3, label: 'စာသားရလဒ်ကို အချောသတ်နေသည်...' },
    { stage: 4, label: 'စာသားပြောင်းလဲမှု ၁၀၀% ပြီးဆုံးပါပြီ! ✅' },
  ]);

  // Generate TTS (Requires Login)
  $('generateTtsBtn').addEventListener('click', async () => {
    hideAlert();
    if (!requireLoginGate('အသံထုတ်ရန် Google သို့မဟုတ် Email အကောင့် အရင်ဝင်ပေးပါ။')) {
      return;
    }
    const profile = getActiveProfile();
    const text = $('ttsText').value.trim();
    const voiceId = $('voiceSelect').value;

    if (!text) {
      showAlert('အသံပြောင်းရန် စာသား ရိုက်ထည့်ပေးပါ။');
      return;
    }
    if (!voiceId) {
      showAlert('အသံ (Voice) တစ်ခု ရွေးချယ်ပေးပါ။');
      return;
    }

    const btn = $('generateTtsBtn');
    btn.disabled = true;
    $('ttsSpinner').classList.remove('hidden');
    $('ttsBtnLabel').textContent = 'အသံဖန်တီးနေသည်...';
    ttsProgress.start();

    try {
      const res = await fetch(`/api/tts?profile=${encodeURIComponent(profile.id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile: profile.id,
          text,
          voice_id: voiceId,
          mode: $('ttsModeSelect').value,
          emotion: $('emotionSelect').value,
          language: $('ttsLanguageSelect').value,
          gender: selectedGender,
          age: selectedAge,
          speed: Number($('speedSlider').value),
          stability: Number($('stabilitySlider').value),
          similarity_boost: Number($('similaritySlider').value),
          style: Number($('styleSlider').value),
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `HTTP ${res.status}`);
      }

      const contentType = res.headers.get('content-type') || 'audio/mpeg';
      const wasTranslated = res.headers.get('x-was-translated') === 'true';
      const rawSpoken = res.headers.get('x-spoken-text');
      const spokenText = rawSpoken ? decodeURIComponent(rawSpoken) : text;
      const ext = contentType.includes('wav') ? 'wav' : 'mp3';
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const voiceName = allVoices.find((v) => v.voice_id === voiceId)?.name || 'Voice';
      const emotionText = $('emotionSelect').selectedOptions[0]?.textContent || '';

      ttsProgress.finish();

      const notice = $('spokenTextNotice');
      if (wasTranslated && spokenText) {
        notice.textContent = `ဘာသာပြန်၍ ဖတ်ပြသော စာသား: "${spokenText}"`;
        notice.classList.remove('hidden');
      } else {
        notice.classList.add('hidden');
      }

      currentAudioBlob = blob;
      currentAudioExt = ext;
      $('ttsOutputCard').classList.remove('hidden');
      const audio = $('ttsAudio');
      audio.src = url;
      applyLiveAudioEffects();
      drawStaticBars($('ttsVisualizer'));
      audio.play().catch(() => {});

      const now = new Date();
      const durationStr = await measureAudioDuration(blob);
      await addHistoryItem({
        id: `${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
        type: 'tts',
        text: wasTranslated ? `${text} → ${spokenText}` : text,
        spokenText,
        translated: wasTranslated,
        profileName: profile.name,
        voiceName,
        emotion: $('emotionSelect').value,
        language: $('ttsLanguageSelect').value,
        speed: Number($('speedSlider').value),
        effectPreset: $('effectPresetSelect').value,
        emotionText,
        ext,
        blob,
        url,
        createdAtMs: now.getTime(),
        dateStr: now.toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: '2-digit' }),
        timeStr: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        durationStr,
      });
    } catch (err) {
      ttsProgress.fail();
      showAlert(`အသံဖန်တီးမှု မအောင်မြင်ပါ: ${err.message}`);
    } finally {
      btn.disabled = false;
      $('ttsSpinner').classList.add('hidden');
      $('ttsBtnLabel').textContent = 'အသံထွက်ဖတ်မယ်';
    }
  });

  // ==================== PERMANENT AUDIO HISTORY (INDEXEDDB + FIRESTORE) ====================
  const HISTORY_DB_NAME = 'VoiceFU_History_DB';
  const HISTORY_STORE_NAME = 'audio_history';

  function openHistoryDB() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error('IndexedDB unsupported'));
      const req = indexedDB.open(HISTORY_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(HISTORY_STORE_NAME)) {
          db.createObjectStore(HISTORY_STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbPutHistory(record) {
    try {
      const db = await openHistoryDB();
      const tx = db.transaction(HISTORY_STORE_NAME, 'readwrite');
      const { url, ...storable } = record;
      tx.objectStore(HISTORY_STORE_NAME).put(storable);
      await new Promise((res, rej) => {
        tx.oncomplete = res;
        tx.onerror = rej;
      });
      db.close();
    } catch {
      // ignore
    }
  }

  async function idbGetAllHistory() {
    try {
      const db = await openHistoryDB();
      const tx = db.transaction(HISTORY_STORE_NAME, 'readonly');
      const req = tx.objectStore(HISTORY_STORE_NAME).getAll();
      const rows = await new Promise((res, rej) => {
        req.onsuccess = () => res(req.result || []);
        req.onerror = rej;
      });
      db.close();
      return rows
        .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
        .map((r) => ({
          ...r,
          url: r.blob ? URL.createObjectURL(r.blob) : null,
        }));
    } catch {
      return [];
    }
  }

  async function idbDeleteHistory(id) {
    try {
      const db = await openHistoryDB();
      const tx = db.transaction(HISTORY_STORE_NAME, 'readwrite');
      tx.objectStore(HISTORY_STORE_NAME).delete(id);
      await new Promise((res, rej) => {
        tx.oncomplete = res;
        tx.onerror = rej;
      });
      db.close();
    } catch {
      // ignore
    }
  }

  async function idbClearHistory() {
    try {
      const db = await openHistoryDB();
      const tx = db.transaction(HISTORY_STORE_NAME, 'readwrite');
      tx.objectStore(HISTORY_STORE_NAME).clear();
      await new Promise((res, rej) => {
        tx.oncomplete = res;
        tx.onerror = rej;
      });
      db.close();
    } catch {
      // ignore
    }
  }

  function measureAudioDuration(blob) {
    return new Promise((resolve) => {
      try {
        const tmpUrl = URL.createObjectURL(blob);
        const audio = new Audio();
        audio.preload = 'metadata';
        audio.onloadedmetadata = () => {
          const sec = Number.isFinite(audio.duration) ? Math.round(audio.duration) : 0;
          URL.revokeObjectURL(tmpUrl);
          const m = String(Math.floor(sec / 60)).padStart(2, '0');
          const s = String(sec % 60).padStart(2, '0');
          resolve(`${m}:${s}`);
        };
        audio.onerror = () => {
          URL.revokeObjectURL(tmpUrl);
          resolve('00:00');
        };
        audio.src = tmpUrl;
      } catch {
        resolve('00:00');
      }
    });
  }

  function renderHistory() {
    $('historyCount').textContent = String(historyItems.length);
    if ($('historyTabBadge')) $('historyTabBadge').textContent = String(historyItems.length);
    const clearAllBtn = $('clearAllHistoryBtn');
    clearAllBtn.classList.toggle('hidden', historyItems.length === 0);

    const list = $('historyList');
    list.innerHTML = '';

    if (!historyItems.length) {
      list.innerHTML = '<p class="empty-state">အသံထုတ်ပြီးသား မှတ်တမ်းများ ဒီနေရာတွင် အမြဲတမ်း ရှိနေပါမည်။</p>';
      return;
    }

    for (const h of historyItems) {
      const row = document.createElement('div');
      row.className = 'history-item';

      const info = document.createElement('div');
      info.style.minWidth = '0';
      info.style.flex = '1';

      const txt = document.createElement('div');
      txt.className = 'history-text';
      txt.textContent = h.text;

      const meta = document.createElement('div');
      meta.className = 'history-meta';
      meta.textContent = `${h.profileName || 'Jarlab Voice'} • ${h.voiceName || 'Voice'}`;

      const pills = document.createElement('div');
      pills.className = 'history-meta-pills';
      const dStr = h.dateStr || '';
      const tStr = h.timeStr || h.time || '';
      const durStr = h.durationStr || '';
      if (dStr) {
        const dp = document.createElement('span');
        dp.className = 'h-pill';
        dp.textContent = `📅 ${dStr}`;
        pills.appendChild(dp);
      }
      if (tStr) {
        const tp = document.createElement('span');
        tp.className = 'h-pill h-pill-time';
        tp.textContent = `🕒 ${tStr}`;
        pills.appendChild(tp);
      }
      if (durStr) {
        const durp = document.createElement('span');
        durp.className = 'h-pill h-pill-dur';
        durp.textContent = `⏱ ${durStr}`;
        pills.appendChild(durp);
      }

      info.appendChild(txt);
      info.appendChild(meta);
      info.appendChild(pills);

      const actions = document.createElement('div');
      actions.className = 'history-actions';

      const playBtn = document.createElement('button');
      playBtn.className = 'btn btn-secondary btn-sm';
      playBtn.type = 'button';
      playBtn.textContent = h.url ? '▶' : '↺';
      playBtn.title = h.url ? 'နားထောင်ရန်' : 'စာသားပြန်တင်ရန်';
      playBtn.addEventListener('click', () => {
        if (h.url) {
          currentAudioBlob = h.blob;
          currentAudioExt = h.ext || 'wav';
          $('ttsOutputCard').classList.remove('hidden');
          $('ttsAudio').src = h.url;
          applyLiveAudioEffects();
          switchTab('tts');
          $('ttsAudio').play().catch(() => {});
        } else {
          $('ttsText').value = h.text;
          updateCharCount();
          switchTab('tts');
          $('ttsText').focus();
        }
      });

      actions.appendChild(playBtn);

      if (h.url) {
        const dl = document.createElement('a');
        dl.className = 'btn btn-ghost btn-sm';
        dl.href = h.url;
        dl.download = `voice-fu-${h.createdAtMs || Date.now()}.${h.ext || 'wav'}`;
        dl.textContent = '↓';
        dl.title = 'ဒေါင်းလုဒ်';
        actions.appendChild(dl);
      }

      const delBtn = document.createElement('button');
      delBtn.className = 'btn btn-danger-ghost btn-sm';
      delBtn.type = 'button';
      delBtn.textContent = '🗑';
      delBtn.title = 'ဖျက်ရန်';
      delBtn.addEventListener('click', async () => {
        if (h.url) URL.revokeObjectURL(h.url);
        await idbDeleteHistory(h.id);
        if (currentUser && h.cloudId && window.VoiceFUAuth) {
          window.VoiceFUAuth.deleteHistory(currentUser.uid, h.cloudId).catch(() => {});
        }
        historyItems = historyItems.filter((item) => item.id !== h.id);
        renderHistory();
      });

      actions.appendChild(delBtn);

      row.appendChild(info);
      row.appendChild(actions);
      list.appendChild(row);
    }
  }

  async function addHistoryItem(item) {
    historyItems.unshift(item);
    renderHistory();
    await idbPutHistory(item);
    if (currentUser && window.VoiceFUAuth) {
      window.VoiceFUAuth.saveHistory(currentUser.uid, item)
        .then(async (cloudId) => {
          if (cloudId) {
            item.cloudId = cloudId;
            await idbPutHistory(item);
          }
        })
        .catch(() => {});
    }
  }

  $('clearAllHistoryBtn').addEventListener('click', async () => {
    for (const h of historyItems) {
      if (h.url) URL.revokeObjectURL(h.url);
    }
    historyItems = [];
    renderHistory();
    await idbClearHistory();
    if (currentUser && window.VoiceFUAuth) {
      window.VoiceFUAuth.clearHistory(currentUser.uid).catch(() => {});
    }
  });

  // Load permanently saved audio history from IndexedDB on startup
  idbGetAllHistory().then((savedRows) => {
    if (savedRows.length) {
      const existingIds = new Set(historyItems.map((x) => x.id));
      const newOnes = savedRows.filter((r) => !existingIds.has(r.id));
      historyItems = [...historyItems, ...newOnes].sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      renderHistory();
    }
  });

  // ==================== SPEECH TO TEXT ====================
  function setSttAudio(blob, filename) {
    if (sttAudioUrl) URL.revokeObjectURL(sttAudioUrl);
    sttAudioBlob = blob;
    sttAudioFilename = filename || 'audio.webm';
    sttAudioUrl = URL.createObjectURL(blob);

    $('sttFileName').textContent = `${sttAudioFilename} (${(blob.size / 1024).toFixed(1)} KB)`;
    $('sttAudioPreview').src = sttAudioUrl;
    $('sttPreviewBox').classList.remove('hidden');
    $('transcribeBtn').disabled = false;
  }

  function clearSttAudio() {
    if (sttAudioUrl) URL.revokeObjectURL(sttAudioUrl);
    sttAudioBlob = null;
    sttAudioUrl = null;
    $('sttAudioPreview').src = '';
    $('sttPreviewBox').classList.add('hidden');
    $('audioFileInput').value = '';
    $('transcribeBtn').disabled = true;
  }

  $('clearSttAudioBtn').addEventListener('click', clearSttAudio);

  const dropZone = $('dropZone');
  const fileInput = $('audioFileInput');

  dropZone.addEventListener('click', () => fileInput.click());
  dropZone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInput.click();
    }
  });

  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('dragover');
  });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('dragover');
    const file = e.dataTransfer?.files?.[0];
    if (file) setSttAudio(file, file.name);
  });

  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (file) setSttAudio(file, file.name);
  });

  // Live Microphone Recording
  function formatTime(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  function startMicVisualizer(stream) {
    try {
      micAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const src = micAudioCtx.createMediaStreamSource(stream);
      const analyser = micAudioCtx.createAnalyser();
      analyser.fftSize = 128;
      src.connect(analyser);

      const canvas = $('micVisualizer');
      const ctx = canvas.getContext('2d');
      const data = new Uint8Array(analyser.frequencyBinCount);

      const draw = () => {
        const w = (canvas.width = canvas.clientWidth || 260);
        const h = canvas.height;
        analyser.getByteFrequencyData(data);
        ctx.clearRect(0, 0, w, h);
        const bars = 28;
        const step = w / bars;
        ctx.fillStyle = '#06b6d4';
        for (let i = 0; i < bars; i++) {
          const val = data[i % data.length] / 255;
          const barH = Math.max(4, val * (h - 8));
          ctx.fillRect(i * step + 2, (h - barH) / 2, Math.max(2, step - 4), barH);
        }
        micAnimFrame = requestAnimationFrame(draw);
      };
      draw();
    } catch {
      // Ignore visualizer error
    }
  }

  function stopMicVisualizer() {
    if (micAnimFrame) cancelAnimationFrame(micAnimFrame);
    micAnimFrame = null;
    if (micAudioCtx) {
      micAudioCtx.close().catch(() => {});
      micAudioCtx = null;
    }
    const canvas = $('micVisualizer');
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  $('recordBtn').addEventListener('click', async () => {
    hideAlert();
    if (mediaRecorder && mediaRecorder.state === 'recording') {
      mediaRecorder.stop();
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      showAlert('သင့် Browser သည် Microphone အသံသွင်းခြင်းကို မပံ့ပိုးပါ။');
      return;
    }

    try {
      recordingStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';

      mediaRecorder = mimeType
        ? new MediaRecorder(recordingStream, { mimeType })
        : new MediaRecorder(recordingStream);

      recordingChunks = [];
      mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) recordingChunks.push(e.data);
      };

      mediaRecorder.onstop = () => {
        clearInterval(recordInterval);
        stopMicVisualizer();
        recordingStream.getTracks().forEach((t) => t.stop());
        $('recordBtn').classList.remove('recording');
        $('recordStatus').textContent = 'မိုက်ခရိုဖုန်းဖြင့် အသံသွင်းမယ်';

        const blobType = mediaRecorder.mimeType || 'audio/webm';
        const ext = blobType.includes('mp4') ? 'm4a' : blobType.includes('ogg') ? 'ogg' : 'webm';
        const blob = new Blob(recordingChunks, { type: blobType });
        if (blob.size > 0) {
          setSttAudio(blob, `recording-${Date.now()}.${ext}`);
        }
      };

      mediaRecorder.start();
      recordSeconds = 0;
      $('recordTimer').textContent = '00:00';
      $('recordBtn').classList.add('recording');
      $('recordStatus').textContent = 'အသံသွင်းနေသည်... (ရပ်ရန် နှိပ်ပါ)';
      startMicVisualizer(recordingStream);

      recordInterval = setInterval(() => {
        recordSeconds += 1;
        $('recordTimer').textContent = formatTime(recordSeconds);
      }, 1000);
    } catch (err) {
      showAlert(`Microphone ခွင့်ပြုချက် မရရှိပါ: ${err.message}`);
    }
  });

  // Transcribe Audio (Requires Login)
  $('transcribeBtn').addEventListener('click', async () => {
    hideAlert();
    if (!requireLoginGate('အသံမှ စာသားပြောင်းရန် Google သို့မဟုတ် Email အကောင့် အရင်ဝင်ပေးပါ။')) {
      return;
    }
    const profile = getActiveProfile();
    if (!sttAudioBlob) {
      showAlert('အသံသွင်းပါ သို့မဟုတ် အသံဖိုင် တစ်ခု တင်ပေးပါ။');
      return;
    }

    const btn = $('transcribeBtn');
    btn.disabled = true;
    $('sttSpinner').classList.remove('hidden');
    $('sttBtnLabel').textContent = 'စာသားပြောင်းနေသည်...';
    sttProgress.start();

    try {
      const params = new URLSearchParams({
        profile: profile.id,
        mode: $('sttModeSelect').value,
        filename: sttAudioFilename,
        diarize: String($('diarizeToggle').checked),
        tag_audio_events: String($('audioEventsToggle').checked),
      });
      const lang = $('sttLanguageSelect').value;
      if (lang) params.set('language_code', lang);
      const outLang = $('sttOutputLanguageSelect')?.value;
      if (outLang) params.set('output_language', outLang);

      const res = await fetch(`/api/stt?${params.toString()}`, {
        method: 'POST',
        headers: {
          'Content-Type': sttAudioBlob.type || 'audio/webm',
        },
        body: sttAudioBlob,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }

      sttProgress.finish();

      const transcript = data.text || '';
      $('sttOutput').value = transcript;

      const hasText = Boolean(transcript.trim());
      $('copyTranscriptBtn').disabled = !hasText;
      $('downloadTranscriptBtn').disabled = !hasText;
      $('sendToTtsBtn').disabled = !hasText;

      const langBadge = $('detectedLangBadge');
      if (data.language_code) {
        const prob = typeof data.language_probability === 'number'
          ? ` (${Math.round(data.language_probability * 100)}%)`
          : '';
        langBadge.textContent = `Lang: ${data.language_code}${prob}`;
        langBadge.classList.remove('hidden');
      } else {
        langBadge.classList.add('hidden');
      }

      const words = Array.isArray(data.words) ? data.words : [];
      const details = $('wordsDetails');
      const container = $('wordsContainer');
      container.innerHTML = '';

      if (words.length) {
        details.classList.remove('hidden');
        for (const w of words) {
          if (w.type === 'spacing') continue;
          const chip = document.createElement('span');
          chip.className = 'word-chip';
          const spk = w.speaker_id ? `[${w.speaker_id}] ` : '';
          const ts = typeof w.start === 'number' ? `${w.start.toFixed(1)}s` : '';
          chip.innerHTML = `${escapeHtml(spk + (w.text || ''))}<small>${escapeHtml(ts)}</small>`;
          container.appendChild(chip);
        }
      } else {
        details.classList.add('hidden');
      }
    } catch (err) {
      sttProgress.fail();
      showAlert(`Speech-to-Text မအောင်မြင်ပါ: ${err.message}`);
    } finally {
      btn.disabled = !sttAudioBlob;
      $('sttSpinner').classList.add('hidden');
      $('sttBtnLabel').textContent = 'စာသားပြောင်းမယ်';
    }
  });

  $('copyTranscriptBtn').addEventListener('click', async () => {
    const text = $('sttOutput').value;
    if (!text) return;
    await navigator.clipboard.writeText(text);
    showAlert('စာသားကို Copy ကူးပြီးပါပြီ။', 'success');
    setTimeout(hideAlert, 2500);
  });

  $('downloadTranscriptBtn').addEventListener('click', () => {
    const text = $('sttOutput').value;
    if (!text) return;
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `voice-fu-transcript-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  });

  $('sendToTtsBtn').addEventListener('click', () => {
    const text = $('sttOutput').value.trim();
    if (!text) return;
    $('ttsText').value = text;
    updateCharCount();
    const targetClone = activeClonedVoice || clonedVoices[0];
    if (targetClone && $('voiceSelect')) {
      let opt = Array.from($('voiceSelect').options).find((o) => o.value === targetClone.voice_id);
      if (!opt) {
        opt = document.createElement('option');
        opt.value = targetClone.voice_id;
        opt.textContent = `🎙 ${targetClone.name} (My Cloned Voice)`;
        $('voiceSelect').prepend(opt);
      }
      $('voiceSelect').value = targetClone.voice_id;
      updateQuickSettingsSummary();
    }
    switchTab('tts');
    $('ttsText').focus();
  });

  // ==================== FREE VERSION 1-MONTH COUNTDOWN (26 DEC 2026 -> 27 JAN 2027) ====================
  const FREE_TRIAL_START = new Date('2026-12-26T00:00:00+06:30').getTime();
  const FREE_TRIAL_END = new Date('2027-01-27T00:00:00+06:30').getTime();

  function updateLaunchCountdown() {
    const now = Date.now();
    const diff = FREE_TRIAL_END - now;

    if (diff <= 0) {
      // Free trial ended -> switch to Pro Version Launch banner (NO pricing)
      $('cdDays').textContent = '00';
      $('cdHours').textContent = '00';
      $('cdMinutes').textContent = '00';
      $('cdSeconds').textContent = '00';

      $('launchBanner').classList.add('launch-pro-active');
      $('planStatusPill').className = 'plan-pill plan-pill-pro';
      $('planStatusPill').textContent = '★ PRO VERSION LAUNCHED';
      $('launchHeadline').textContent = 'Voice FU — Pro Version စတင်မိတ်ဆက်ပါပြီ!';
      $('launchSubtitle').innerHTML =
        '၁ လ အခမဲ့ အစမ်းသုံးကာလ ပြီးဆုံးသွားပြီဖြစ်ပါသည်။ အဆင့်မြင့် Feature များအတွက် <strong>Pro Version</strong> ကို ဝယ်ယူအသုံးပြုနိုင်ပါပြီ။';
      $('headerPlanBadge').className = 'mini-plan-badge mini-pro';
      $('headerPlanBadge').textContent = 'PRO';
      unlockProGateUI();
      return;
    }

    const totalSec = Math.floor(diff / 1000);
    const days = Math.floor(totalSec / 86400);
    const hours = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;

    $('cdDays').textContent = String(days).padStart(2, '0');
    $('cdHours').textContent = String(hours).padStart(2, '0');
    $('cdMinutes').textContent = String(mins).padStart(2, '0');
    $('cdSeconds').textContent = String(secs).padStart(2, '0');
  }

  updateLaunchCountdown();
  setInterval(updateLaunchCountdown, 1000);

  // ==================== LOGIN GATE & FREE / PRO SELECTION ====================
  function unlockProGateUI() {
    const proBtn = $('selectProVersionBtn');
    const proChip = $('authPlanProChip');
    if (proBtn) {
      proBtn.disabled = false;
      proBtn.setAttribute('aria-disabled', 'false');
      proBtn.classList.remove('locked');
      $('gateProStatus').textContent = 'ဖွင့်လှစ်ပြီးပါပြီ';
      $('gateProDesc').textContent = 'Pro Version ကို ယခု ဝယ်ယူအသုံးပြုနိုင်ပါပြီ။';
      $('gateProBtnText').textContent = '★ Pro Version ဖြင့် ဝင်ရောက်မယ် →';
    }
    if (proChip) {
      proChip.classList.remove('locked');
      proChip.innerHTML = '<strong>★ Pro Version</strong><span>ယခု ဖွင့်လှစ်ပြီးပါပြီ</span>';
    }
  }

  function openPlanGateModal() {
    if (Date.now() >= FREE_TRIAL_END) {
      unlockProGateUI();
    }
    $('planGateModal').classList.remove('hidden');
  }

  function closePlanGateModal() {
    $('planGateModal').classList.add('hidden');
  }

  $('selectFreeVersionBtn').addEventListener('click', () => {
    if (currentUser) {
      sessionStorage.setItem(`voicefu_plan_selected_${currentUser.uid}`, 'free');
    }
    closePlanGateModal();
    showAlert('Free Version ဖြင့် ဝင်ရောက်ပြီးပါပြီ။ စတင်အသုံးပြုနိုင်ပါသည်။', 'success');
    setTimeout(hideAlert, 3000);
  });

  $('selectProVersionBtn').addEventListener('click', () => {
    if (Date.now() < FREE_TRIAL_END) return;
    if (currentUser) {
      sessionStorage.setItem(`voicefu_plan_selected_${currentUser.uid}`, 'pro');
    }
    closePlanGateModal();
  });

  function requireLoginGate(message) {
    if (!currentUser) {
      openAuthModal('login');
      showAuthAlert(message || 'ဆက်လက်အသုံးပြုရန် Google သို့မဟုတ် Email အကောင့် အရင်ဝင်ပေးပါ။');
      return false;
    }
    const chosen = sessionStorage.getItem(`voicefu_plan_selected_${currentUser.uid}`);
    if (!chosen) {
      openPlanGateModal();
      return false;
    }
    return true;
  }

  // ==================== FIREBASE AUTH & CLOUD STORE UI ====================
  function showAuthAlert(msg, type = 'error') {
    const el = $('authAlert');
    $('authAlertMsg').textContent = msg;
    el.classList.remove('hidden', 'alert-success');
    if (type === 'success') el.classList.add('alert-success');
  }
  function hideAuthAlert() {
    $('authAlert').classList.add('hidden');
  }

  function switchAuthMode(mode) {
    hideAuthAlert();
    $('authTabLogin').classList.toggle('active', mode === 'login');
    $('authTabSignup').classList.toggle('active', mode === 'signup');
    $('authTabForgot').classList.toggle('active', mode === 'forgot');
    $('loginForm').classList.toggle('hidden', mode !== 'login');
    $('signupForm').classList.toggle('hidden', mode !== 'signup');
    $('forgotForm').classList.toggle('hidden', mode !== 'forgot');
    $('googleBtnWrap').classList.toggle('hidden', mode === 'forgot');
  }

  function openAuthModal(mode = 'login') {
    switchAuthMode(mode);
    $('authModal').classList.remove('hidden');
  }
  function closeAuthModal() {
    $('authModal').classList.add('hidden');
    hideAuthAlert();
  }

  $('openAuthBtn').addEventListener('click', () => openAuthModal('login'));
  $('closeAuthBtn').addEventListener('click', closeAuthModal);
  $('authModal').addEventListener('click', (e) => {
    if (e.target === $('authModal')) closeAuthModal();
  });
  $('authTabLogin').addEventListener('click', () => switchAuthMode('login'));
  $('authTabSignup').addEventListener('click', () => switchAuthMode('signup'));
  $('authTabForgot').addEventListener('click', () => switchAuthMode('forgot'));
  $('goToForgotBtn').addEventListener('click', () => switchAuthMode('forgot'));
  $('backToLoginBtn').addEventListener('click', () => switchAuthMode('login'));

  $('googleSignInBtn').addEventListener('click', async () => {
    hideAuthAlert();
    try {
      await window.VoiceFUAuth?.signInWithGoogle();
      closeAuthModal();
      showAlert('Google အကောင့်ဖြင့် အောင်မြင်စွာ ဝင်ရောက်ပြီးပါပြီ။', 'success');
      setTimeout(hideAlert, 3000);
    } catch (err) {
      showAuthAlert(err.message);
    }
  });

  $('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    hideAuthAlert();
    const btn = $('loginSubmitBtn');
    btn.disabled = true;
    try {
      await window.VoiceFUAuth?.signInEmail($('loginEmail').value.trim(), $('loginPassword').value);
      closeAuthModal();
      showAlert('အကောင့် ဝင်ရောက်မှု အောင်မြင်ပါသည်။', 'success');
      setTimeout(hideAlert, 3000);
    } catch (err) {
      showAuthAlert(err.message);
    } finally {
      btn.disabled = false;
    }
  });

  $('signupForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    hideAuthAlert();
    const btn = $('signupSubmitBtn');
    btn.disabled = true;
    try {
      await window.VoiceFUAuth?.signUpEmail(
        $('signupName').value.trim(),
        $('signupEmail').value.trim(),
        $('signupPassword').value
      );
      closeAuthModal();
      showAlert('အကောင့်အသစ် ဖွင့်လှစ်ပြီးပါပြီ။', 'success');
      setTimeout(hideAlert, 3000);
    } catch (err) {
      showAuthAlert(err.message);
    } finally {
      btn.disabled = false;
    }
  });

  $('forgotForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    hideAuthAlert();
    const btn = $('forgotSubmitBtn');
    btn.disabled = true;
    try {
      await window.VoiceFUAuth?.resetPassword($('forgotEmail').value.trim());
      showAuthAlert('Password Reset Link ကို သင့် Email သို့ ပေးပို့ပြီးပါပြီ။ Inbox / Spam ကို စစ်ဆေးပါ။', 'success');
    } catch (err) {
      showAuthAlert(err.message);
    } finally {
      btn.disabled = false;
    }
  });

  $('signOutBtn').addEventListener('click', async () => {
    await window.VoiceFUAuth?.logout();
    showAlert('အကောင့်မှ ထွက်ခွာပြီးပါပြီ (Signed Out)။', 'success');
    setTimeout(hideAlert, 3000);
  });

  function renderSavedScripts() {
    $('storeCount').textContent = String(savedScripts.length);
    const list = $('storeList');
    list.innerHTML = '';
    if (!savedScripts.length) {
      list.innerHTML = '<p class="empty-state">☁ သိမ်းမယ် ခလုတ်ကို နှိပ်၍ စာသားများကို Cloud ထဲတွင် သိမ်းဆည်းနိုင်ပါသည်။</p>';
      return;
    }
    for (const s of savedScripts) {
      const row = document.createElement('div');
      row.className = 'history-item';

      const info = document.createElement('div');
      info.style.minWidth = '0';
      info.style.flex = '1';

      const titleEl = document.createElement('div');
      titleEl.className = 'history-text';
      titleEl.textContent = s.title || s.text;

      const metaEl = document.createElement('div');
      metaEl.className = 'history-meta';
      metaEl.textContent = s.text.slice(0, 80);

      info.appendChild(titleEl);
      info.appendChild(metaEl);

      const actions = document.createElement('div');
      actions.className = 'history-actions';

      const loadBtn = document.createElement('button');
      loadBtn.className = 'btn btn-secondary btn-sm';
      loadBtn.type = 'button';
      loadBtn.textContent = 'သုံးမယ်';
      loadBtn.addEventListener('click', () => {
        $('ttsText').value = s.text;
        updateCharCount();
        switchTab('tts');
        $('ttsText').focus();
      });

      const delBtn = document.createElement('button');
      delBtn.className = 'btn btn-danger-ghost btn-sm';
      delBtn.type = 'button';
      delBtn.textContent = '🗑';
      delBtn.addEventListener('click', async () => {
        if (currentUser && window.VoiceFUAuth) {
          await window.VoiceFUAuth.deleteStoreItem(currentUser.uid, s.id).catch(() => {});
        }
        savedScripts = savedScripts.filter((x) => x.id !== s.id);
        renderSavedScripts();
      });

      actions.appendChild(loadBtn);
      actions.appendChild(delBtn);
      row.appendChild(info);
      row.appendChild(actions);
      list.appendChild(row);
    }
  }

  $('saveScriptBtn').addEventListener('click', async () => {
    const text = $('ttsText').value.trim();
    if (!text) {
      showAlert('သိမ်းဆည်းရန် စာသား အရင်ရိုက်ထည့်ပေးပါ။');
      return;
    }
    if (!currentUser) {
      openAuthModal('login');
      showAuthAlert('Cloud Store ထဲတွင် သိမ်းဆည်းရန် အကောင့် အရင်ဝင်ပေးပါ။');
      return;
    }
    try {
      const title = text.slice(0, 42) + (text.length > 42 ? '...' : '');
      const settings = {
        profile: activeProfileId,
        voiceId: $('voiceSelect').value,
        emotion: $('emotionSelect').value,
        language: $('ttsLanguageSelect').value,
        speed: Number($('speedSlider').value),
        effectPreset: $('effectPresetSelect').value,
      };
      const id = await window.VoiceFUAuth.saveScript(currentUser.uid, title, text, settings);
      savedScripts.unshift({ id, title, text, settings });
      renderSavedScripts();
      showAlert('စာသားကို Firebase Cloud Store ထဲတွင် သိမ်းဆည်းပြီးပါပြီ။', 'success');
      setTimeout(hideAlert, 2500);
    } catch (err) {
      showAlert(`သိမ်းဆည်းမှု မအောင်မြင်ပါ: ${err.message}`);
    }
  });

  // ==================== USER PROFILE MODAL LOGIC ====================
  function showProfileAlert(msg, type = 'error') {
    const el = $('profileAlert');
    $('profileAlertMsg').textContent = msg;
    el.classList.remove('hidden', 'alert-success');
    if (type === 'success') el.classList.add('alert-success');
  }
  function hideProfileAlert() {
    $('profileAlert').classList.add('hidden');
  }

  function formatMemberId(uid) {
    const clean = String(uid || '00000000').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 8).padEnd(8, '0');
    return `VF-${clean.slice(0, 4)}-${clean.slice(4, 8)}`;
  }

  function applyAvatarToUI(displayName, photoURL) {
    const initial = (displayName || 'U').charAt(0).toUpperCase();
    $('userNameLabel').textContent = displayName || 'User';
    $('ccHolderName').textContent = displayName || 'Voice FU User';

    if (photoURL) {
      $('userAvatar').src = photoURL;
      $('userAvatar').classList.remove('hidden');
      $('userInitial').classList.add('hidden');
      $('profilePhotoImg').src = photoURL;
      $('profilePhotoImg').classList.remove('hidden');
      $('profilePhotoInitial').classList.add('hidden');
    } else {
      $('userAvatar').classList.add('hidden');
      $('userInitial').textContent = initial;
      $('userInitial').classList.remove('hidden');
      $('profilePhotoImg').classList.add('hidden');
      $('profilePhotoInitial').textContent = initial;
      $('profilePhotoInitial').classList.remove('hidden');
    }
  }

  function updateProfilePlanAndCard() {
    const isAfterFreePeriod = Date.now() >= FREE_TRIAL_END;
    const isPro = currentUserProfile?.plan === 'pro' && isAfterFreePeriod;
    const cc = $('memberCreditCard');
    cc.classList.toggle('cc-pro', isPro);

    if (isPro) {
      $('ccPlanBadge').className = 'plan-pill plan-pill-pro';
      $('ccPlanBadge').textContent = '★ PRO VERSION';
      $('ccBalanceAmount').textContent = '★ Pro Active';
      $('ccBalanceSub').textContent = 'Voice FU Pro Member (၄,၀၀၀ ကျပ် / လ)';
      $('profilePlanText').textContent = 'Pro Version';
      $('profilePlanDesc').innerHTML =
        'သင်သည် <strong>Pro Version</strong> ကို အသုံးပြုနေပါသည်။ အဆင့်မြင့် Feature များအားလုံးကို အကန့်အသတ်မရှိ အသုံးပြုနိုင်ပါသည်။';
    } else if (isAfterFreePeriod) {
      $('ccPlanBadge').className = 'plan-pill plan-pill-pro';
      $('ccPlanBadge').textContent = '★ PRO READY';
      $('ccBalanceAmount').textContent = '0 Credits';
      $('ccBalanceSub').textContent = 'Pro Version ဝယ်ယူရန် — မြန်မာငွေ ၄,၀၀၀ ကျပ်';
      $('profilePlanText').textContent = 'Free Period ပြီးဆုံး';
      $('profilePlanDesc').innerHTML =
        '၁ လ အခမဲ့ အစမ်းသုံးကာလ ပြီးဆုံးသွားပြီဖြစ်ပါသည်။ <strong>Pro Version</strong> ကို <strong>မြန်မာငွေ ၄,၀၀၀ ကျပ်</strong> ဖြင့် ဝယ်ယူအသုံးပြုနိုင်ပါပြီ။';
    } else {
      $('ccPlanBadge').className = 'plan-pill plan-pill-free';
      $('ccPlanBadge').textContent = '✦ FREE VERSION';
      $('ccBalanceAmount').textContent = '∞ Unlimited';
      $('ccBalanceSub').textContent = 'Free Version အစမ်းသုံးကာလ (၂၆ ဒီဇင်ဘာ ၂၀၂၆ — ၂၇ ဇန်နဝါရီ ၂၀၂၇)';
      $('profilePlanText').textContent = 'Free Version';
      $('profilePlanDesc').innerHTML =
        'လောလောဆယ် ၁ လ အခမဲ့ကာလဖြစ်၍ Credit ကို <strong>Unlimited</strong> အခမဲ့ အသုံးပြုနိုင်ပါသည်။ ၁ လ ပြည့်ပြီးနောက် Pro Version ဝယ်ယူအသုံးပြုပါက <strong>မြန်မာငွေ ၄,၀၀၀ ကျပ်</strong> ကျသင့်ပါမည်။ (လက်ရှိတွင် ငွေပေးချေရန် မလိုအပ်ပါ။)';
    }
  }

  function openProfileModal() {
    if (!currentUser) {
      openAuthModal('login');
      return;
    }
    hideProfileAlert();
    const displayName = currentUserProfile?.displayName || currentUser.displayName || currentUser.email?.split('@')[0] || 'User';
    const birthday = currentUserProfile?.birthday || '';
    draftPhotoURL = currentUserProfile?.photoURL || currentUser.photoURL || '';

    $('profileEmailDisplay').textContent = currentUser.email || '';
    $('profileNameInput').value = displayName;
    $('profileBirthdayInput').value = birthday;
    $('ccMemberId').textContent = currentUserProfile?.memberId || formatMemberId(currentUser.uid);

    applyAvatarToUI(displayName, draftPhotoURL);
    updateProfilePlanAndCard();
    $('profileModal').classList.remove('hidden');
  }

  function closeProfileModal() {
    $('profileModal').classList.add('hidden');
  }

  $('openProfileBtn').addEventListener('click', openProfileModal);
  $('closeProfileBtn').addEventListener('click', closeProfileModal);
  $('copyMemberIdBtn').addEventListener('click', async () => {
    const mid = $('ccMemberId').textContent.trim();
    if (!mid) return;
    await navigator.clipboard.writeText(mid);
    showProfileAlert(`Member ID (${mid}) ကို Copy ကူးပြီးပါပြီ။`, 'success');
    setTimeout(hideProfileAlert, 2500);
  });
  $('profileModal').addEventListener('click', (e) => {
    if (e.target === $('profileModal')) closeProfileModal();
  });
  $('profileSignOutBtn').addEventListener('click', async () => {
    closeProfileModal();
    await window.VoiceFUAuth?.logout();
    showAlert('အကောင့်မှ ထွက်ခွာပြီးပါပြီ (Signed Out)။', 'success');
    setTimeout(hideAlert, 3000);
  });

  // Resize & compress uploaded avatar image to crisp 200x200 JPEG data URL
  function compressAvatarFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const size = 200;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          resolve(canvas.toDataURL('image/jpeg', 0.8));
        };
        img.onerror = () => reject(new Error('ပုံဖိုင် ဖတ်၍ မရပါ။'));
        img.src = reader.result;
      };
      reader.onerror = () => reject(new Error('ပုံဖိုင် ဖတ်၍ မရပါ။'));
      reader.readAsDataURL(file);
    });
  }

  $('uploadPhotoBtn').addEventListener('click', () => $('profilePhotoInput').click());
  $('profilePhotoInput').addEventListener('change', async () => {
    const file = $('profilePhotoInput').files?.[0];
    if (!file) return;
    hideProfileAlert();
    try {
      draftPhotoURL = await compressAvatarFile(file);
      applyAvatarToUI($('profileNameInput').value.trim() || 'User', draftPhotoURL);
    } catch (err) {
      showProfileAlert(err.message);
    }
    $('profilePhotoInput').value = '';
  });

  $('removePhotoBtn').addEventListener('click', () => {
    draftPhotoURL = '';
    applyAvatarToUI($('profileNameInput').value.trim() || 'User', '');
  });

  $('profileNameInput').addEventListener('input', () => {
    const nm = $('profileNameInput').value.trim() || 'Voice FU User';
    $('ccHolderName').textContent = nm;
  });

  $('profileForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentUser || !window.VoiceFUAuth) return;
    hideProfileAlert();
    const btn = $('saveProfileBtn');
    btn.disabled = true;
    btn.textContent = 'သိမ်းဆည်းနေသည်...';

    try {
      const saved = await window.VoiceFUAuth.saveUserProfile(currentUser.uid, {
        displayName: $('profileNameInput').value.trim(),
        birthday: $('profileBirthdayInput').value,
        photoURL: draftPhotoURL,
      });
      currentUserProfile = { ...(currentUserProfile || {}), ...saved };
      applyAvatarToUI(saved.displayName, saved.photoURL);
      showProfileAlert('Profile အချက်အလက်များကို သိမ်းဆည်းပြီးပါပြီ! ✅', 'success');
    } catch (err) {
      showProfileAlert(err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Profile သိမ်းဆည်းမယ်';
    }
  });

  function initFirebaseAuthListener() {
    if (!window.VoiceFUAuth) return;
    window.VoiceFUAuth.onAuthChange(async (user) => {
      currentUser = user;
      const loggedIn = Boolean(user);

      $('openAuthBtn').classList.toggle('hidden', loggedIn);
      $('userAccountPill').classList.toggle('hidden', !loggedIn);
      $('cloudSyncBadge').classList.toggle('hidden', !loggedIn);
      $('cloudStoreCard').classList.toggle('hidden', !loggedIn);

      if (loggedIn) {
        const displayName = user.displayName || user.email?.split('@')[0] || 'User';
        $('userNameLabel').textContent = displayName;
        if (user.photoURL) {
          $('userAvatar').src = user.photoURL;
          $('userAvatar').classList.remove('hidden');
          $('userInitial').classList.add('hidden');
        } else {
          $('userAvatar').classList.add('hidden');
          $('userInitial').textContent = displayName.charAt(0).toUpperCase();
          $('userInitial').classList.remove('hidden');
        }

        // After login, show Free (active) & Pro (dimmed/locked) selection before entering app
        if (!sessionStorage.getItem(`voicefu_plan_selected_${user.uid}`)) {
          openPlanGateModal();
        }

        try {
          const [profileDoc, cloudHist, storeData] = await Promise.all([
            window.VoiceFUAuth.getUserProfile(user.uid),
            window.VoiceFUAuth.loadHistory(user.uid),
            window.VoiceFUAuth.loadStore(user.uid),
          ]);
          currentUserProfile = profileDoc || { displayName, photoURL: user.photoURL || '', birthday: '', plan: 'free' };
          applyAvatarToUI(currentUserProfile.displayName || displayName, currentUserProfile.photoURL || user.photoURL || '');
          updateProfilePlanAndCard();

          const existingCloudIds = new Set(historyItems.map((h) => h.cloudId).filter(Boolean));
          const mappedCloud = cloudHist
            .filter((c) => !existingCloudIds.has(c.id))
            .map((c) => ({ ...c, cloudId: c.id }));
          historyItems = [...historyItems, ...mappedCloud].sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
          renderHistory();

          savedScripts = storeData.scripts || [];
          renderSavedScripts();
        } catch {
          // Non-fatal if Firestore not yet provisioned
        }
      } else {
        currentUserProfile = null;
        historyItems = historyItems.filter((h) => !h.fromCloud);
        renderHistory();
        savedScripts = [];
        renderSavedScripts();
      }
    });
  }

  if (window.VoiceFUAuth) {
    initFirebaseAuthListener();
  } else {
    window.addEventListener('voicefu-firebase-ready', initFirebaseAuthListener, { once: true });
  }

  // ==================== VOICE CLONE ====================
  let cloneAudioBlob = null;
  let cloneAudioUrl = null;
  let cloneRecorder = null;
  let cloneChunks = [];
  let cloneStream = null;
  let cloneInterval = null;
  let cloneSeconds = 0;
  let cloneAnimFrame = null;
  let cloneMicCtx = null;
  let activeClonedVoice = null;

  try {
    clonedVoices = JSON.parse(localStorage.getItem('voicefu_cloned_voices') || '[]');
    if (!Array.isArray(clonedVoices)) clonedVoices = [];
  } catch {
    clonedVoices = [];
  }

  function saveClonedVoicesToStorage() {
    try {
      localStorage.setItem('voicefu_cloned_voices', JSON.stringify(clonedVoices.slice(0, 15)));
    } catch {
      // ignore
    }
  }

  function renderClonedVoicesList() {
    const countEl = $('cloneCount');
    const listEl = $('cloneList');
    if (!countEl || !listEl) return;

    countEl.textContent = String(clonedVoices.length);
    listEl.innerHTML = '';

    if (!clonedVoices.length) {
      listEl.innerHTML = '<p class="empty-state">Voice Clone ဖန်တီးပြီးပါက ဒီနေရာတွင် ပေါ်လာပြီး TTS တွင် တိုက်ရိုက် ရွေးချယ်အသုံးပြုနိုင်ပါမည်။</p>';
      return;
    }

    for (const cv of clonedVoices) {
      const row = document.createElement('div');
      row.className = 'history-item';

      const info = document.createElement('div');
      info.style.minWidth = '0';
      info.style.flex = '1';

      const title = document.createElement('div');
      title.className = 'history-text';
      title.textContent = `🎙 ${cv.name}`;

      const meta = document.createElement('div');
      meta.className = 'history-meta';
      meta.textContent = cv.createdAt ? `ဖန်တီးချိန်: ${cv.createdAt}` : 'Cloned Voice';

      info.appendChild(title);
      info.appendChild(meta);

      const actions = document.createElement('div');
      actions.className = 'history-actions';

      const useBtn = document.createElement('button');
      useBtn.className = 'btn btn-secondary btn-sm';
      useBtn.type = 'button';
      useBtn.textContent = 'သုံးမယ်';
      useBtn.addEventListener('click', () => {
        activeClonedVoice = cv;
        $('cloneTestCard')?.classList.remove('hidden');
        if ($('activeCloneNameBadge')) $('activeCloneNameBadge').textContent = cv.name;
        if ($('voiceSelect')) {
          let opt = Array.from($('voiceSelect').options).find((o) => o.value === cv.voice_id);
          if (!opt) {
            opt = document.createElement('option');
            opt.value = cv.voice_id;
            opt.textContent = `🎙 ${cv.name} (My Cloned Voice)`;
            $('voiceSelect').prepend(opt);
          }
          $('voiceSelect').value = cv.voice_id;
          updateQuickSettingsSummary();
        }
      });

      const delBtn = document.createElement('button');
      delBtn.className = 'btn btn-danger-ghost btn-sm';
      delBtn.type = 'button';
      delBtn.textContent = '🗑';
      delBtn.addEventListener('click', () => {
        clonedVoices = clonedVoices.filter((x) => x.voice_id !== cv.voice_id);
        saveClonedVoicesToStorage();
        renderClonedVoicesList();
      });

      actions.appendChild(useBtn);
      actions.appendChild(delBtn);
      row.appendChild(info);
      row.appendChild(actions);
      listEl.appendChild(row);
    }
  }

  function setCloneAudio(blob, filename) {
    if (cloneAudioUrl) URL.revokeObjectURL(cloneAudioUrl);
    cloneAudioBlob = blob;
    cloneAudioUrl = URL.createObjectURL(blob);
    if ($('cloneFileName')) $('cloneFileName').textContent = `${filename} (${(blob.size / 1024).toFixed(1)} KB)`;
    if ($('cloneAudioPreview')) $('cloneAudioPreview').src = cloneAudioUrl;
    $('clonePreviewBox')?.classList.remove('hidden');
    if ($('createCloneBtn')) $('createCloneBtn').disabled = false;
  }

  function clearCloneAudio() {
    if (cloneAudioUrl) URL.revokeObjectURL(cloneAudioUrl);
    cloneAudioBlob = null;
    cloneAudioUrl = null;
    if ($('cloneAudioPreview')) $('cloneAudioPreview').src = '';
    $('clonePreviewBox')?.classList.add('hidden');
    if ($('cloneFileInput')) $('cloneFileInput').value = '';
    if ($('createCloneBtn')) $('createCloneBtn').disabled = true;
  }

  $('clearCloneAudioBtn')?.addEventListener('click', clearCloneAudio);

  const cloneDropZone = $('cloneDropZone');
  const cloneFileInput = $('cloneFileInput');
  if (cloneDropZone && cloneFileInput) {
    cloneDropZone.addEventListener('click', () => cloneFileInput.click());
    cloneDropZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      cloneDropZone.classList.add('dragover');
    });
    cloneDropZone.addEventListener('dragleave', () => cloneDropZone.classList.remove('dragover'));
    cloneDropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      cloneDropZone.classList.remove('dragover');
      const file = e.dataTransfer?.files?.[0];
      if (file) setCloneAudio(file, file.name);
    });
    cloneFileInput.addEventListener('change', () => {
      const file = cloneFileInput.files?.[0];
      if (file) setCloneAudio(file, file.name);
    });
  }

  function startCloneMicVisualizer(stream) {
    try {
      cloneMicCtx = new (window.AudioContext || window.webkitAudioContext)();
      const src = cloneMicCtx.createMediaStreamSource(stream);
      const analyser = cloneMicCtx.createAnalyser();
      analyser.fftSize = 128;
      src.connect(analyser);
      const canvas = $('cloneMicVisualizer');
      const ctx = canvas.getContext('2d');
      const data = new Uint8Array(analyser.frequencyBinCount);
      const draw = () => {
        const w = (canvas.width = canvas.clientWidth || 260);
        const h = canvas.height;
        analyser.getByteFrequencyData(data);
        ctx.clearRect(0, 0, w, h);
        const bars = 28;
        const step = w / bars;
        ctx.fillStyle = '#a855f7';
        for (let i = 0; i < bars; i++) {
          const val = data[i % data.length] / 255;
          const barH = Math.max(4, val * (h - 8));
          ctx.fillRect(i * step + 2, (h - barH) / 2, Math.max(2, step - 4), barH);
        }
        cloneAnimFrame = requestAnimationFrame(draw);
      };
      draw();
    } catch {
      // ignore
    }
  }

  function stopCloneMicVisualizer() {
    if (cloneAnimFrame) cancelAnimationFrame(cloneAnimFrame);
    cloneAnimFrame = null;
    if (cloneMicCtx) {
      cloneMicCtx.close().catch(() => {});
      cloneMicCtx = null;
    }
    const canvas = $('cloneMicVisualizer');
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  $('cloneRecordBtn')?.addEventListener('click', async () => {
    hideAlert();
    if (cloneRecorder && cloneRecorder.state === 'recording') {
      cloneRecorder.stop();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      showAlert('သင့် Browser သည် Microphone အသံသွင်းခြင်းကို မပံ့ပိုးပါ။');
      return;
    }
    try {
      cloneStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : '';
      cloneRecorder = mimeType ? new MediaRecorder(cloneStream, { mimeType }) : new MediaRecorder(cloneStream);
      cloneChunks = [];
      cloneRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) cloneChunks.push(e.data);
      };
      cloneRecorder.onstop = () => {
        clearInterval(cloneInterval);
        stopCloneMicVisualizer();
        cloneStream.getTracks().forEach((t) => t.stop());
        $('cloneRecordBtn').classList.remove('recording');
        $('cloneRecordStatus').textContent = 'မိုက်ခရိုဖုန်းဖြင့် အသံသွင်းမယ် (5–15s)';
        const blobType = cloneRecorder.mimeType || 'audio/webm';
        const blob = new Blob(cloneChunks, { type: blobType });
        if (blob.size > 0) setCloneAudio(blob, `my-voice-${Date.now()}.webm`);
      };
      cloneRecorder.start();
      cloneSeconds = 0;
      $('cloneRecordTimer').textContent = '00:00';
      $('cloneRecordBtn').classList.add('recording');
      $('cloneRecordStatus').textContent = 'အသံသွင်းနေသည်... (5–15s ပြောပြီး ရပ်ပါ)';
      startCloneMicVisualizer(cloneStream);
      cloneInterval = setInterval(() => {
        cloneSeconds += 1;
        $('cloneRecordTimer').textContent = formatTime(cloneSeconds);
      }, 1000);
    } catch (err) {
      showAlert(`Microphone ခွင့်ပြုချက် မရရှိပါ: ${err.message}`);
    }
  });

  async function blobToWavBase64(blob) {
    const arr = await blob.arrayBuffer();
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const decoded = await ctx.decodeAudioData(arr.slice(0));
    ctx.close().catch(() => {});
    const wavBlob = audioBufferToWavBlob(decoded);
    const wavBuf = new Uint8Array(await wavBlob.arrayBuffer());
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < wavBuf.length; i += chunk) {
      bin += String.fromCharCode(...wavBuf.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  $('createCloneBtn')?.addEventListener('click', async () => {
    hideAlert();
    if (!requireLoginGate('Voice Clone ပြုလုပ်ရန် Google သို့မဟုတ် Email အကောင့် အရင်ဝင်ပေးပါ။')) return;
    if (!cloneAudioBlob) {
      showAlert('Voice Clone ပြုလုပ်ရန် အသံသွင်းပါ သို့မဟုတ် အသံဖိုင် တင်ပေးပါ။');
      return;
    }
    if (!$('cloneConsentToggle')?.checked) {
      showAlert('Voice Consent အတည်ပြုချက်ကို အမှန်ခြစ်ပေးပါ။');
      return;
    }

    const btn = $('createCloneBtn');
    btn.disabled = true;
    $('cloneSpinner')?.classList.remove('hidden');
    if ($('cloneBtnLabel')) $('cloneBtnLabel').textContent = 'Voice Clone ဖန်တီးနေသည်...';

    try {
      const wavB64 = await blobToWavBase64(cloneAudioBlob);
      const voiceName = $('cloneVoiceName')?.value.trim() || `My Voice ${clonedVoices.length + 1}`;
      const res = await fetch('/api/voice-clone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: voiceName,
          audioBase64: wavB64,
          mimeType: 'audio/wav',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Voice Clone မအောင်မြင်ပါ။');

      const newVoice = {
        voice_id: data.voice_id,
        name: data.name || voiceName,
        mode: data.mode || 'acoustic',
        createdAt: new Date().toLocaleTimeString(),
      };
      clonedVoices.unshift(newVoice);
      saveClonedVoicesToStorage();
      activeClonedVoice = newVoice;
      renderClonedVoicesList();

      if ($('voiceSelect')) {
        const opt = document.createElement('option');
        opt.value = newVoice.voice_id;
        opt.textContent = `🎙 ${newVoice.name} (My Cloned Voice)`;
        $('voiceSelect').prepend(opt);
        $('voiceSelect').value = newVoice.voice_id;
        updateQuickSettingsSummary();
      }

      $('cloneTestCard')?.classList.remove('hidden');
      if ($('activeCloneNameBadge')) $('activeCloneNameBadge').textContent = newVoice.name;
      if ($('cloneTestText') && !$('cloneTestText').value.trim()) {
        $('cloneTestText').value = 'မင်္ဂလာပါ၊ ဒါက ကျွန်တော့်ရဲ့ ကိုယ်ပိုင် Clone အသံ ဖြစ်ပါတယ်။';
      }

      const msg = data.mode === 'native'
        ? `"${newVoice.name}" 1:1 ကိုယ်ပိုင် Voice Clone ဖန်တီးပြီးပါပြီ! ✅`
        : `"${newVoice.name}" အသံနှင့် အနီးစပ်ဆုံး Voice Match ဖန်တီးပြီးပါပြီ! (1:1 အသံအစစ်အတိုင်း Clone ပြုလုပ်ရန် Paid API Key လိုအပ်ပါသည်)`;
      showAlert(msg, 'success');
      setTimeout(hideAlert, 5500);
    } catch (err) {
      showAlert(`Voice Clone မအောင်မြင်ပါ: ${err.message}`);
    } finally {
      btn.disabled = !cloneAudioBlob;
      $('cloneSpinner')?.classList.add('hidden');
      if ($('cloneBtnLabel')) $('cloneBtnLabel').textContent = '🎙 Voice Clone ဖန်တီးမယ်';
    }
  });

  $('speakCloneBtn')?.addEventListener('click', async () => {
    hideAlert();
    if (!requireLoginGate('Clone အသံဖြင့် ဖတ်ရန် အကောင့် အရင်ဝင်ပေးပါ။')) return;
    if (!activeClonedVoice) return;
    const text = $('cloneTestText')?.value.trim();
    if (!text) {
      showAlert('ဖတ်ခိုင်းလိုသော စာသား ရိုက်ထည့်ပေးပါ။');
      return;
    }

    const btn = $('speakCloneBtn');
    btn.disabled = true;
    $('cloneSpeakSpinner')?.classList.remove('hidden');
    if ($('cloneSpeakLabel')) $('cloneSpeakLabel').textContent = 'အသံထုတ်နေသည်...';

    try {
      const res = await fetch('/api/tts?profile=jarvis-1.1', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile: 'jarvis-1.1',
          text,
          voice_id: activeClonedVoice.voice_id,
          language: $('cloneTestLangSelect')?.value || '',
          emotion: 'neutral',
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'အသံထုတ်၍ မရပါ။');
      }
      const contentType = res.headers.get('content-type') || 'audio/wav';
      const ext = contentType.includes('mpeg') ? 'mp3' : 'wav';
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const audio = $('cloneOutputAudio');
      if (audio) {
        audio.src = url;
        audio.classList.remove('hidden');
        audio.play().catch(() => {});
      }
      const now = new Date();
      const durationStr = await measureAudioDuration(blob);
      await addHistoryItem({
        id: `${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
        type: 'tts',
        text,
        spokenText: text,
        translated: false,
        profileName: 'Voice Clone',
        voiceName: activeClonedVoice.name,
        emotion: 'neutral',
        language: $('cloneTestLangSelect')?.value || '',
        speed: 1.0,
        effectPreset: 'none',
        ext,
        blob,
        url,
        createdAtMs: now.getTime(),
        dateStr: now.toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: '2-digit' }),
        timeStr: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        durationStr,
      });
    } catch (err) {
      showAlert(err.message);
    } finally {
      btn.disabled = false;
      $('cloneSpeakSpinner')?.classList.add('hidden');
      if ($('cloneSpeakLabel')) $('cloneSpeakLabel').textContent = '▶ Clone အသံဖြင့် ဖတ်မယ်';
    }
  });

  $('useCloneInTtsBtn')?.addEventListener('click', () => {
    if (!activeClonedVoice) return;
    if ($('voiceSelect')) {
      let opt = Array.from($('voiceSelect').options).find((o) => o.value === activeClonedVoice.voice_id);
      if (!opt) {
        opt = document.createElement('option');
        opt.value = activeClonedVoice.voice_id;
        opt.textContent = `🎙 ${activeClonedVoice.name} (My Cloned Voice)`;
        $('voiceSelect').prepend(opt);
      }
      $('voiceSelect').value = activeClonedVoice.voice_id;
      updateQuickSettingsSummary();
    }
    switchTab('tts');
  });

  renderClonedVoicesList();

  // ==================== QUICK SETTINGS ICON BAR & 4-TAB SHEET ====================
  function updateQuickSettingsSummary() {
    const voiceOpt = $('voiceSelect')?.selectedOptions?.[0]?.textContent || 'ရွေးချယ်ရန်';
    const shortVoice = voiceOpt.split('(')[0].trim().slice(0, 14) || 'Voice';
    const emoOpt = $('emotionSelect')?.selectedOptions?.[0]?.textContent || 'ပုံမှန်';
    const shortEmo = emoOpt.split('(')[0].trim();
    const langOpt = $('ttsLanguageSelect')?.selectedOptions?.[0]?.textContent || 'Auto';
    const shortLang = langOpt.includes('Auto') ? 'Auto' : langOpt.split('(')[0].trim();
    const spd = Number($('speedSlider')?.value || 1).toFixed(2);
    const fxKey = $('effectPresetSelect')?.value || 'none';
    const fxShort = fxKey === 'none' ? `${spd}x` : `${spd}x • ${fxKey}`;

    if ($('qsVoiceVal')) $('qsVoiceVal').textContent = shortVoice;
    if ($('qsEmotionVal')) $('qsEmotionVal').textContent = shortEmo;
    if ($('qsLangVal')) $('qsLangVal').textContent = shortLang;
    if ($('qsEffectVal')) $('qsEffectVal').textContent = fxShort;
  }

  function switchSettingsTab(tabKey) {
    $('settingsTabBar')?.querySelectorAll('.stab-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.stab === tabKey);
    });
    $('quickSettingsBar')?.querySelectorAll('.qs-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.stab === tabKey);
    });
    document.querySelectorAll('.stab-pane').forEach((p) => {
      p.classList.toggle('active', p.dataset.spane === tabKey);
    });
  }

  function openMobileSettingsSheet(tabKey) {
    switchSettingsTab(tabKey);
    if (window.innerWidth <= 920) {
      $('ttsSettingsDrawer')?.classList.add('open');
      $('settingsSheetBackdrop')?.classList.remove('hidden');
    }
  }

  function closeMobileSettingsSheet() {
    $('ttsSettingsDrawer')?.classList.remove('open');
    $('settingsSheetBackdrop')?.classList.add('hidden');
  }

  $('quickSettingsBar')?.querySelectorAll('.qs-btn').forEach((btn) => {
    btn.addEventListener('click', () => openMobileSettingsSheet(btn.dataset.stab));
  });
  $('settingsTabBar')?.querySelectorAll('.stab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchSettingsTab(btn.dataset.stab));
  });
  $('closeSettingsSheetBtn')?.addEventListener('click', closeMobileSettingsSheet);
  $('settingsSheetBackdrop')?.addEventListener('click', closeMobileSettingsSheet);
  $('ttsLanguageSelect')?.addEventListener('change', updateQuickSettingsSummary);

  // Boot
  updateCharCount();
  updateQuickSettingsSummary();
  loadProfiles();
})();
