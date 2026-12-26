const ENGINE_A_BASE = 'https://api.elevenlabs.io/v1';
const ENGINE_B_EXPRESS = 'https://aiplatform.googleapis.com/v1/publishers/google/models';
const ENGINE_B_FALLBACK = 'https://generativelanguage.googleapis.com/v1beta/models';
const ENGINE_B_TTS_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const ENGINE_B_VOICES_URL = 'https://generativelanguage.googleapis.com/v1beta/voices';
const MAX_BODY_BYTES = 25 * 1024 * 1024;

// Full model pools: high-end, latest, balanced, and lite models for instant rotation & failover
const MODEL_POOLS = {
  engineB_tts: [
    'gemini-3.8-flash-tts',
    'gemini-3.8-flash-lite-tts',
    'gemini-3.1-flash-tts-preview',
    'gemini-2.5-flash-preview-tts',
    'gemini-2.5-pro-preview-tts',
  ],
  engineB_stt: [
    'gemini-3.8-flash',
    'gemini-4-hydrogen',
    'gemini-4-neon',
    'gemini-4-argon',
    'gemini-4-carbon',
    'gemini-4-helium',
    'gemini-3.7-flash',
    'gemini-3.6-flash',
    'gemini-3.5-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-pro-preview',
    'gemini-3.1-flash-lite',
    'gemini-3-flash-preview',
    'gemini-flash-latest',
    'gemini-flash-lite-latest',
    'gemini-pro-latest',
  ],
  engineB_text: [
    'gemini-3.5-flash-lite',
    'gemini-3.8-flash',
    'gemini-4-hydrogen',
    'gemini-4-neon',
    'gemini-4-argon',
    'gemini-4-carbon',
    'gemini-4-helium',
    'gemini-3.7-flash',
    'gemini-3.6-flash',
    'gemini-3.5-flash',
    'gemini-3.1-flash-lite',
    'gemini-flash-latest',
    'gemini-flash-lite-latest',
  ],
  engineA_tts: [
    'eleven_multilingual_v2',
    'eleven_flash_v2_5',
    'eleven_turbo_v2_5',
    'eleven_v3',
  ],
  engineA_stt: [
    'scribe_v2',
    'scribe_v1',
  ],
};

const rrCursors = {
  engineB_tts: 0,
  engineB_stt: 0,
  engineB_text: 0,
  engineB_translate: 0,
  engineA_tts: 0,
  engineA_stt: 0,
};

const modelCooldownUntil = new Map();
let cachedEngineAVoices = [];

const JARVIS_1_1_VOICES = [
  // ကလေးလေး (ယောက်ျားလေး - 4)
  { voice_id: 'boy_playful', internalVoice: 'Puck', name: 'မောင်လေး ဖိုးသား (ပျော်ရွှင်တက်ကြွသော ကလေး)', gender: 'male', age: 'child', personaPrompt: 'Speak as a playful, cheerful 8-year-old boy with a bright, innocent, higher-pitched childlike voice.', labels: { gender: 'male', age: 'child', style: 'ပျော်ရွှင်တက်ကြွ' } },
  { voice_id: 'boy_smart', internalVoice: 'Fenrir', name: 'မောင်လေး ကိုကိုလေး (သွက်လက်ဉာဏ်ကောင်းသော ကလေး)', gender: 'male', age: 'child', personaPrompt: 'Speak as a curious, energetic 9-year-old boy with an expressive, enthusiastic young child voice.', labels: { gender: 'male', age: 'child', style: 'သွက်လက်ဉာဏ်ကောင်း' } },
  { voice_id: 'boy_calm', internalVoice: 'Achird', name: 'မောင်လေး မင်းခန့် (အေးဆေးလိမ္မာသော ကလေး)', gender: 'male', age: 'child', personaPrompt: 'Speak as a polite, gentle, soft-spoken 7-year-old boy with a sweet, calm child voice.', labels: { gender: 'male', age: 'child', style: 'အေးဆေးလိမ္မာ' } },
  { voice_id: 'boy_cartoon', internalVoice: 'Sadachbia', name: 'မောင်လေး ဘိုဘို (ကာတွန်းဟန် ချစ်စရာကလေး)', gender: 'male', age: 'child', personaPrompt: 'Speak as a lively, animated cartoon boy around 6-8 years old with a fun, bouncy kid voice.', labels: { gender: 'male', age: 'child', style: 'ကာတွန်းဟန်' } },
  // ကလေးလေး (မိန်းကလေး - 4)
  { voice_id: 'girl_sweet', internalVoice: 'Leda', name: 'ညီမလေး မီးမီး (ချစ်စရာ ချိုသာသော ကလေး)', gender: 'female', age: 'child', personaPrompt: 'Speak as a sweet, adorable 7-year-old girl with a soft, bright, innocent childlike voice.', labels: { gender: 'female', age: 'child', style: 'ချစ်စရာ ချိုသာ' } },
  { voice_id: 'girl_bright', internalVoice: 'Zephyr', name: 'ညီမလေး ပန်းနု (သွက်လက်ပျော်ရွှင်သော ကလေး)', gender: 'female', age: 'child', personaPrompt: 'Speak as a joyful, talkative 8-year-old girl with a cheerful, sparkling young girl voice.', labels: { gender: 'female', age: 'child', style: 'သွက်လက်ပျော်ရွှင်' } },
  { voice_id: 'girl_gentle', internalVoice: 'Achernar', name: 'ညီမလေး ဆုဆု (နူးညံ့သိမ်မွေ့သော ကလေး)', gender: 'female', age: 'child', personaPrompt: 'Speak as a shy, gentle, soft-spoken 6-year-old little girl with a delicate, tender child voice.', labels: { gender: 'female', age: 'child', style: 'နူးညံ့သိမ်မွေ့' } },
  { voice_id: 'girl_cartoon', internalVoice: 'Laomedeia', name: 'ညီမလေး ချိုချို (ကာတွန်းဟန် တက်ကြွသော ကလေး)', gender: 'female', age: 'child', personaPrompt: 'Speak as an upbeat, playful animated cartoon little girl around 7-9 years old with lively energy.', labels: { gender: 'female', age: 'child', style: 'ကာတွန်းဟန်' } },
  // လူငယ် (ယောက်ျားလေး - 5)
  { voice_id: 'young_male_cool', internalVoice: 'Puck', name: 'ကိုကို အောင်အောင် (သွက်လက်ဖော်ရွေသော လူငယ်)', gender: 'male', age: 'young', personaPrompt: 'Speak as an upbeat, friendly young man in his early 20s with a natural modern tone.', labels: { gender: 'male', age: 'young', style: 'သွက်လက်ဖော်ရွေ' } },
  { voice_id: 'young_male_energetic', internalVoice: 'Fenrir', name: 'ကိုကို ထက်မြက် (တက်ကြွအားမာန်ပါသော လူငယ်)', gender: 'male', age: 'young', personaPrompt: 'Speak as an energetic, enthusiastic young man in his 20s with bold, exciting delivery.', labels: { gender: 'male', age: 'young', style: 'တက်ကြွအားမာန်ပါ' } },
  { voice_id: 'young_male_chill', internalVoice: 'Zubenelgenubi', name: 'ကိုကို နေလင်း (အေးအေးဆေးဆေး စကားပြော လူငယ်)', gender: 'male', age: 'young', personaPrompt: 'Speak as a relaxed, casual, cool young man in his early 20s with a laid-back conversational voice.', labels: { gender: 'male', age: 'young', style: 'အေးဆေး Casual' } },
  { voice_id: 'young_male_smooth', internalVoice: 'Algieba', name: 'ကိုကို ရဲရင့် (ချောမွေ့နွေးထွေးသော လူငယ်)', gender: 'male', age: 'young', personaPrompt: 'Speak as a smooth, charming, warm young man in his mid-20s with a pleasant romantic voice.', labels: { gender: 'male', age: 'young', style: 'ချောမွေ့နွေးထွေး' } },
  { voice_id: 'young_male_friendly', internalVoice: 'Umbriel', name: 'ကိုကို သန့်ဇင် (ရင်းနှီးဖော်ရွေသော လူငယ်)', gender: 'male', age: 'young', personaPrompt: 'Speak as an easy-going, approachable young man in his 20s talking like a close friend.', labels: { gender: 'male', age: 'young', style: 'ရင်းနှီးဖော်ရွေ' } },
  // လူငယ် (မိန်းကလေး - 5)
  { voice_id: 'young_female_bright', internalVoice: 'Zephyr', name: 'မမ သီရိ (ကြည်လင်သွက်လက်သော လူငယ်)', gender: 'female', age: 'young', personaPrompt: 'Speak as a bright, cheerful, articulate young woman in her early 20s.', labels: { gender: 'female', age: 'young', style: 'ကြည်လင်သွက်လက်' } },
  { voice_id: 'young_female_sweet', internalVoice: 'Aoede', name: 'မမ မေမြတ် (ချိုသာနွေးထွေးသော လူငယ်)', gender: 'female', age: 'young', personaPrompt: 'Speak as a breezy, sweet, melodious young woman in her early 20s with a warm voice.', labels: { gender: 'female', age: 'young', style: 'ချိုသာနွေးထွေး' } },
  { voice_id: 'young_female_lively', internalVoice: 'Autonoe', name: 'မမ နှင်းဝေ (ပျော်ရွှင်တက်ကြွသော လူငယ်)', gender: 'female', age: 'young', personaPrompt: 'Speak as a lively, sparkling, enthusiastic young woman in her 20s like a vlogger or host.', labels: { gender: 'female', age: 'young', style: 'Vlogger / Host' } },
  { voice_id: 'young_female_soft', internalVoice: 'Vindemiatrix', name: 'မမ ခင်ခင် (နူးညံ့အေးဆေးသော လူငယ်)', gender: 'female', age: 'young', personaPrompt: 'Speak as a gentle, calm, soft-spoken young woman in her 20s with a soothing voice.', labels: { gender: 'female', age: 'young', style: 'နူးညံ့အေးဆေး' } },
  { voice_id: 'young_female_casual', internalVoice: 'Callirrhoe', name: 'မမ ယမင်း (သဘာဝကျကျ ရင်းနှီးသော လူငယ်)', gender: 'female', age: 'young', personaPrompt: 'Speak as an easy-going, natural young woman in her 20s chatting warmly with a friend.', labels: { gender: 'female', age: 'young', style: 'သဘာဝကျကျ' } },
  // လူလတ်ပိုင်း (ယောက်ျားလေး - 5)
  { voice_id: 'adult_male_news', internalVoice: 'Charon', name: 'ဦးကျော်ဇင် (သတင်းကြေညာ ဩဇာသံ)', gender: 'male', age: 'adult', personaPrompt: 'Speak as an authoritative, informative middle-aged male news anchor in his 40s.', labels: { gender: 'male', age: 'adult', style: 'သတင်းကြေညာ' } },
  { voice_id: 'adult_male_deep', internalVoice: 'Alnilam', name: 'ဦးမင်းသူ (တည်ငြိမ်နက်ရှိုင်းသော အသံ)', gender: 'male', age: 'adult', personaPrompt: 'Speak as a firm, deep-voiced, confident adult man in his late 30s to 40s.', labels: { gender: 'male', age: 'adult', style: 'တည်ငြိမ်နက်ရှိုင်း' } },
  { voice_id: 'adult_male_clear', internalVoice: 'Iapetus', name: 'ဦးသိန်းထွန်း (ကြည်လင်ပြတ်သား ဟောပြောသံ)', gender: 'male', age: 'adult', personaPrompt: 'Speak as a clear, articulate adult male presenter and teacher in his 40s.', labels: { gender: 'male', age: 'adult', style: 'ဟောပြော / သင်ကြား' } },
  { voice_id: 'adult_male_narrator', internalVoice: 'Sadaltager', name: 'ဦးအောင်မြင့် (ဇာတ်ကြောင်းပြော ပညာရှင်သံ)', gender: 'male', age: 'adult', personaPrompt: 'Speak as a knowledgeable, captivating adult male documentary and audiobook narrator.', labels: { gender: 'male', age: 'adult', style: 'ဇာတ်ကြောင်းပြော' } },
  { voice_id: 'adult_male_even', internalVoice: 'Schedar', name: 'ဦးဝင်းနိုင် (မျှတတည်ငြိမ် စီးပွားရေးသံ)', gender: 'male', age: 'adult', personaPrompt: 'Speak as an even, composed, professional middle-aged businessman in his 40s.', labels: { gender: 'male', age: 'adult', style: 'စီးပွားရေး / Formal' } },
  // လူလတ်ပိုင်း (မိန်းကလေး - 5)
  { voice_id: 'adult_female_pro', internalVoice: 'Kore', name: 'ဒေါ်မေသူ (ပရော်ဖက်ရှင်နယ် ကြည်လင်အသံ)', gender: 'female', age: 'adult', personaPrompt: 'Speak as a firm, poised, professional adult woman in her late 30s.', labels: { gender: 'female', age: 'adult', style: 'ပရော်ဖက်ရှင်နယ်' } },
  { voice_id: 'adult_female_clear', internalVoice: 'Erinome', name: 'ဒေါ်စန္ဒာ (သတင်းကြေညာ ပြတ်သားအသံ)', gender: 'female', age: 'adult', personaPrompt: 'Speak as a crystal-clear, articulate adult female news presenter in her 30s-40s.', labels: { gender: 'female', age: 'adult', style: 'သတင်းကြေညာ' } },
  { voice_id: 'adult_female_smooth', internalVoice: 'Despina', name: 'ဒေါ်နီလာ (ချောမွေ့နွေးထွေးသော အသံ)', gender: 'female', age: 'adult', personaPrompt: 'Speak as a smooth, warm, comforting adult woman in her 30s-40s with a rich voice.', labels: { gender: 'female', age: 'adult', style: 'ချောမွေ့နွေးထွေး' } },
  { voice_id: 'adult_female_confident', internalVoice: 'Pulcherrima', name: 'ဒေါ်ခိုင်ဇာ (ယုံကြည်မှုရှိသော ဟောပြောသံ)', gender: 'female', age: 'adult', personaPrompt: 'Speak as a forward, confident, charismatic adult female speaker in her 30s-40s.', labels: { gender: 'female', age: 'adult', style: 'ယုံကြည်မှုရှိသော' } },
  { voice_id: 'adult_female_mature', internalVoice: 'Gacrux', name: 'ဒေါ်အေးအေး (ရင့်ကျက်တည်ငြိမ်သော အသံ)', gender: 'female', age: 'adult', personaPrompt: 'Speak as a mature, dignified, reassuring adult woman in her 40s-50s.', labels: { gender: 'female', age: 'adult', style: 'ရင့်ကျက်တည်ငြိမ်' } },
  // အဘိုးကြီး (4)
  { voice_id: 'elderly_male_kind', internalVoice: 'Orus', name: 'အဘိုး ဦးဘ (ကြင်နာနွေးထွေးသော အဘိုးကြီး)', gender: 'male', age: 'elderly', personaPrompt: 'Speak as a kind, warm elderly grandfather in his 70s with a gentle, slow, wise aged male voice.', labels: { gender: 'male', age: 'elderly', style: 'ကြင်နာနွေးထွေး' } },
  { voice_id: 'elderly_male_raspy', internalVoice: 'Algenib', name: 'အဘိုး ဦးလှ (အသံဩရှရှ အဘိုးကြီး)', gender: 'male', age: 'elderly', personaPrompt: 'Speak as a gravelly, weathered elderly grandfather in his late 70s with a raspy, authentic old man voice.', labels: { gender: 'male', age: 'elderly', style: 'အသံဩရှရှ' } },
  { voice_id: 'elderly_male_story', internalVoice: 'Rasalgethi', name: 'အဘိုး ဦးမြင့် (ပုံပြင်ပြော အဘိုးကြီး)', gender: 'male', age: 'elderly', personaPrompt: 'Speak as a beloved elderly grandfather telling bedtime stories to grandchildren, warm and expressive.', labels: { gender: 'male', age: 'elderly', style: 'ပုံပြင်ပြော' } },
  { voice_id: 'elderly_male_wise', internalVoice: 'Enceladus', name: 'အဘိုး ဦးတင် (အေးဆေးတည်ငြိမ် ပညာရှိ အဘိုးကြီး)', gender: 'male', age: 'elderly', personaPrompt: 'Speak as a calm, breathy, deeply wise elderly elder in his 70s-80s giving gentle life advice.', labels: { gender: 'male', age: 'elderly', style: 'ပညာရှိ တည်ငြိမ်' } },
  // အဘွားကြီး (4)
  { voice_id: 'elderly_female_warm', internalVoice: 'Sulafat', name: 'အဘွား ဒေါ်မြ (ချစ်ခင်ကြင်နာသော အဘွားကြီး)', gender: 'female', age: 'elderly', personaPrompt: 'Speak as a loving, warm elderly grandmother in her 70s with a tender, caring aged female voice.', labels: { gender: 'female', age: 'elderly', style: 'ချစ်ခင်ကြင်နာ' } },
  { voice_id: 'elderly_female_gentle', internalVoice: 'Vindemiatrix', name: 'အဘွား ဒေါ်ခင် (နူးညံ့သိမ်မွေ့သော အဘွားကြီး)', gender: 'female', age: 'elderly', personaPrompt: 'Speak as a soft, fragile, gentle elderly grandmother in her late 70s speaking slowly and sweetly.', labels: { gender: 'female', age: 'elderly', style: 'နူးညံ့သိမ်မွေ့' } },
  { voice_id: 'elderly_female_story', internalVoice: 'Gacrux', name: 'အဘွား ဒေါ်သန်း (ပုံပြင်ပြော အဘွားကြီး)', gender: 'female', age: 'elderly', personaPrompt: 'Speak as a warm, expressive elderly grandmother telling folk tales to children with gentle pacing.', labels: { gender: 'female', age: 'elderly', style: 'ပုံပြင်ပြော' } },
  { voice_id: 'elderly_female_cheerful', internalVoice: 'Callirrhoe', name: 'အဘွား ဒေါ်စိန် (ပျော်ရွှင်ဖော်ရွေသော အဘွားကြီး)', gender: 'female', age: 'elderly', personaPrompt: 'Speak as a cheerful, lively, humorous elderly grandmother in her 70s with a bright, friendly aged voice.', labels: { gender: 'female', age: 'elderly', style: 'ပျော်ရွှင်ဖော်ရွေ' } },
];

const EMOTION_DIRECTIONS = {
  neutral: { prompt: 'Deliver in a natural, balanced, everyday conversational tone.', stability: 0.55, style: 0.0, speed: 1.0 },
  happy: { prompt: 'Deliver with a happy, joyful, smiling, and cheerful tone.', stability: 0.4, style: 0.45, speed: 1.05 },
  sad: { prompt: 'Deliver with a sad, melancholic, gentle, and emotional tone, slightly slower.', stability: 0.35, style: 0.4, speed: 0.9 },
  angry: { prompt: 'Deliver with an angry, stern, intense, and forceful tone.', stability: 0.3, style: 0.65, speed: 1.08 },
  excited: { prompt: 'Deliver with high energy, enthusiasm, and excitement!', stability: 0.3, style: 0.7, speed: 1.1 },
  calm: { prompt: 'Deliver in a very calm, soothing, peaceful, and relaxing voice.', stability: 0.75, style: 0.15, speed: 0.92 },
  whisper: { prompt: 'Deliver in a soft, intimate, quiet whispering tone.', stability: 0.6, style: 0.3, speed: 0.9 },
  storytelling: { prompt: 'Deliver in a warm, captivating storytelling style with expressive pauses.', stability: 0.45, style: 0.55, speed: 0.96 },
  news: { prompt: 'Deliver in a clear, formal, authoritative news broadcast anchor tone.', stability: 0.7, style: 0.2, speed: 1.02 },
};

const LANGUAGE_NAMES = {
  '': 'Auto-detect',
  mya: 'Burmese (Myanmar)',
  eng: 'English',
  tha: 'Thai',
  jpn: 'Japanese',
  kor: 'Korean',
  zho: 'Mandarin Chinese',
  hin: 'Hindi',
  vie: 'Vietnamese',
  ind: 'Indonesian',
  msa: 'Malay',
  fra: 'French',
  deu: 'German',
  spa: 'Spanish',
  ara: 'Arabic',
  rus: 'Russian',
};

const FRIENDLY_BUSY_MSG = 'လက်ရှိအချိန်တွင် စနစ် အလုပ်များနေပါသည်။ ခဏစောင့်ပြီး ထပ်မံကြိုးစားကြည့်ပေးပါ။';

function buildProfiles(env) {
  return {
    'jarvis-1.0': {
      id: 'jarvis-1.0',
      name: 'Jarlab Voice 1.0',
      brand: 'Jarlab Flash',
      badge: 'Jarlab Flash • v1.0',
      description: 'သဘာဝကျပြီး ကြည်လင်ပြတ်သားသော အသံထွက်နှင့် စကားသံဖမ်းယူမှု',
      engine: 'a',
      apiKey: (env.JARLAB_V1_API_KEY || '').trim(),
      publicTtsModes: [
        { id: 'standard', label: 'Jarlab Voice 1.0 Studio (အရည်အသွေးမြင့်)' },
        { id: 'fast', label: 'Jarlab Voice 1.0 Rapid (အမြန်နှုန်းမြင့်)' },
        { id: 'balanced', label: 'Jarlab Voice 1.0 Balanced (မျှတ)' },
      ],
      publicSttModes: [
        { id: 'standard', label: 'Jarlab Voice 1.0 Listen Pro' },
        { id: 'classic', label: 'Jarlab Voice 1.0 Listen Classic' },
      ],
    },
    'jarvis-1.1': {
      id: 'jarvis-1.1',
      name: 'Jarlab Voice 1.1',
      brand: 'Jarlab Flash',
      badge: 'Jarlab Flash • v1.1',
      description: 'အသက်အရွယ်၊ ခံစားချက် (Emotion) နှင့် ဘာသာစကားစုံ အထူးပံ့ပိုးမှု',
      engine: 'b',
      apiKey: (env.JARLAB_V1_1_API_KEY || '').trim(),
      publicTtsModes: [
        { id: 'standard', label: 'Jarlab Voice 1.1 Expressive (မြန်ဆန် + Emotion)' },
        { id: 'pro', label: 'Jarlab Voice 1.1 Studio Pro (အသေးစိတ်အရည်အသွေး)' },
      ],
      publicSttModes: [
        { id: 'standard', label: 'Jarlab Voice 1.1 Listen Fast' },
        { id: 'pro', label: 'Jarlab Voice 1.1 Listen Ultra' },
      ],
    },
  };
}

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function markModelCooldown(modelId, statusCode) {
  const now = Date.now();
  if (statusCode === 429) modelCooldownUntil.set(modelId, now + 10 * 60 * 1000);
  else if (statusCode === 404) modelCooldownUntil.set(modelId, now + 60 * 60 * 1000);
  else if (statusCode >= 500) modelCooldownUntil.set(modelId, now + 60 * 1000);
}

function getRotatedCandidates(poolKey, baseModels) {
  const unique = Array.from(new Set(baseModels.filter(Boolean)));
  if (!unique.length) return [];
  const start = rrCursors[poolKey] % unique.length;
  rrCursors[poolKey] = (start + 1) % unique.length;
  const rotated = [...unique.slice(start), ...unique.slice(0, start)];
  const now = Date.now();
  const ready = rotated.filter((m) => (modelCooldownUntil.get(m) || 0) <= now);
  const cooling = rotated.filter((m) => (modelCooldownUntil.get(m) || 0) > now);
  return [...ready, ...cooling];
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 20000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(id);
  }
}

const VALID_STUDIO_VOICES = new Set([
  'Zephyr','Puck','Charon','Kore','Fenrir','Leda','Orus','Aoede','Callirrhoe','Autonoe',
  'Enceladus','Iapetus','Umbriel','Algieba','Despina','Erinome','Algenib','Rasalgethi',
  'Laomedeia','Achernar','Alnilam','Schedar','Gacrux','Pulcherrima','Achird',
  'Zubenelgenubi','Vindemiatrix','Sadachbia','Sadaltager','Sulafat',
]);

function encodeClonedVoiceToken(baseVoice, stylePrompt) {
  const cleanBase = VALID_STUDIO_VOICES.has(baseVoice) ? baseVoice : 'Kore';
  const cleanStyle = String(stylePrompt || 'natural speaking voice').slice(0, 180);
  const b64 = bytesToBase64(new TextEncoder().encode(cleanStyle))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `vfc_${cleanBase}_${b64}`;
}

function decodeClonedVoiceToken(voiceId) {
  if (!String(voiceId || '').startsWith('vfc_')) return null;
  const parts = String(voiceId).split('_');
  if (parts.length < 3) return null;
  const baseVoice = VALID_STUDIO_VOICES.has(parts[1]) ? parts[1] : 'Kore';
  const b64 = parts.slice(2).join('_').replace(/-/g, '+').replace(/_/g, '/');
  try {
    const pad = b64.length % 4 ? '='.repeat(4 - (b64.length % 4)) : '';
    const stylePrompt = new TextDecoder().decode(base64ToBytes(b64 + pad));
    return { baseVoice, stylePrompt };
  } catch {
    return { baseVoice, stylePrompt: 'natural speaking voice' };
  }
}

function containsBurmese(text) {
  return /[\u1000-\u109F\uAA60-\uAA7F]/.test(String(text || ''));
}

function clamp(val, min, max, fallback) {
  const n = Number(val);
  if (Number.isNaN(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function normalizeAge(rawAge = '') {
  const a = String(rawAge).toLowerCase();
  if (a.includes('child') || a.includes('kid')) return 'child';
  if (a.includes('young')) return 'young';
  if (a.includes('old') || a.includes('elder') || a.includes('senior')) return 'elderly';
  return 'adult';
}

function normalizeGender(rawGender = '') {
  const g = String(rawGender).toLowerCase();
  if (g.includes('female') || g.includes('woman') || g.includes('girl')) return 'female';
  if (g.includes('male') || g.includes('man') || g.includes('boy')) return 'male';
  return 'other';
}

function pickPersonaForFilters(genderFilter, ageFilter) {
  const g = genderFilter && genderFilter !== 'all' ? genderFilter : null;
  const a = ageFilter && ageFilter !== 'all' ? ageFilter : null;
  let match = JARVIS_1_1_VOICES.find((v) => (!g || v.gender === g) && (!a || v.age === a));
  if (!match && g) match = JARVIS_1_1_VOICES.find((v) => v.gender === g);
  if (!match && a) match = JARVIS_1_1_VOICES.find((v) => v.age === a);
  return match || JARVIS_1_1_VOICES.find((v) => v.voice_id === 'adult_female_pro') || JARVIS_1_1_VOICES[0];
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function bytesToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function pcmToWavBytes(pcmBytes, sampleRate = 24000, channels = 1, bitDepth = 16) {
  const byteRate = sampleRate * channels * (bitDepth / 8);
  const blockAlign = channels * (bitDepth / 8);
  const out = new Uint8Array(44 + pcmBytes.length);
  const view = new DataView(out.buffer);
  const writeStr = (off, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + pcmBytes.length, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeStr(36, 'data');
  view.setUint32(40, pcmBytes.length, true);
  out.set(pcmBytes, 44);
  return out;
}

async function callEngineB(modelId, apiKey, payload) {
  const endpoints = [
    `${ENGINE_B_FALLBACK}/${encodeURIComponent(modelId)}:generateContent`,
    `${ENGINE_B_EXPRESS}/${encodeURIComponent(modelId)}:generateContent`,
  ];

  let lastStatus = 502;
  for (const url of endpoints) {
    const upstream = await fetchWithTimeout(
      url,
      {
        method: 'POST',
        headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      18000
    );
    if (upstream.ok) return upstream;
    lastStatus = upstream.status;
    if (![400, 401, 403, 404].includes(upstream.status)) break;
  }
  const err = new Error(FRIENDLY_BUSY_MSG);
  err.status = lastStatus;
  throw err;
}

function containsDevanagari(text) {
  return /[\u0900-\u097F]/.test(String(text || ''));
}

function containsCJK(text) {
  return /[\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/.test(String(text || ''));
}

function containsThai(text) {
  return /[\u0E00-\u0E7F]/.test(String(text || ''));
}

async function translateTextIfNeeded(text, languageCode, engineBKey) {
  const langName = LANGUAGE_NAMES[languageCode];
  if (!languageCode || !langName || langName === 'Auto-detect') return { spokenText: text, translated: false };
  // Skip translation only if script clearly matches target language
  if (languageCode === 'mya' && containsBurmese(text)) return { spokenText: text, translated: false };
  if (languageCode === 'hin' && containsDevanagari(text)) return { spokenText: text, translated: false };
  if (languageCode === 'tha' && containsThai(text)) return { spokenText: text, translated: false };
  if (['jpn', 'kor', 'zho'].includes(languageCode) && containsCJK(text)) return { spokenText: text, translated: false };
  if (languageCode === 'eng' && /^[\x00-\x7F]+$/.test(text)) return { spokenText: text, translated: false };
  if (!engineBKey) return { spokenText: text, translated: false };

  const prompt = [
    `Translate the following text accurately and naturally into ${langName} for text-to-speech.`,
    `Rules:`,
    `1. Keep the exact meaning. Do NOT add greetings, explanations, labels, or extra sentences.`,
    `2. If the text is already in ${langName}, return it unchanged.`,
    `3. Output ONLY the translated text in ${langName}'s native script.`,
    '',
    `Text: ${text}`,
  ].join('\n');

  const candidates = getRotatedCandidates('engineB_translate', MODEL_POOLS.engineB_text);
  for (const candidateModel of candidates) {
    try {
      const upstream = await callEngineB(candidateModel, engineBKey, {
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.1 },
      });
      const data = await upstream.json();
      const out = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
      if (out) return { spokenText: out, translated: out !== text };
    } catch (e) {
      markModelCooldown(candidateModel, e.status || 500);
    }
  }
  return { spokenText: text, translated: false };
}

async function getFallbackEngineAVoiceId(engineAKey, genderFilter) {
  if (!engineAKey) return null;
  if (!cachedEngineAVoices.length) {
    try {
      const r = await fetchWithTimeout(`${ENGINE_A_BASE}/voices`, {
        headers: { 'xi-api-key': engineAKey, Accept: 'application/json' },
      }, 10000);
      if (r.ok) {
        const d = await r.json();
        cachedEngineAVoices = (d.voices || []).map((v) => ({
          voice_id: v.voice_id,
          gender: normalizeGender(v.labels?.gender),
        }));
      }
    } catch {
      // ignore
    }
  }
  if (!cachedEngineAVoices.length) return null;
  if (genderFilter && genderFilter !== 'all') {
    const match = cachedEngineAVoices.find((v) => v.gender === genderFilter);
    if (match) return match.voice_id;
  }
  return cachedEngineAVoices[0].voice_id;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname, searchParams } = url;

    if (!pathname.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
    }

    const profiles = buildProfiles(env);
    const getProfile = (id) => profiles[id] || profiles['jarvis-1.0'];

    if (pathname === '/api/firebase-config' && request.method === 'GET') {
      const cfg = {
        apiKey: (env.FIREBASE_API_KEY || 'AIzaSyCUWk2tg8UJQMv3EwY8Lh6xaadYFUo_x2c').trim(),
        authDomain: (env.FIREBASE_AUTH_DOMAIN || 'voice4u-96bc5.firebaseapp.com').trim(),
        projectId: (env.FIREBASE_PROJECT_ID || 'voice4u-96bc5').trim(),
        storageBucket: (env.FIREBASE_STORAGE_BUCKET || 'voice4u-96bc5.firebasestorage.app').trim(),
        messagingSenderId: (env.FIREBASE_MESSAGING_SENDER_ID || '585040500995').trim(),
        appId: (env.FIREBASE_APP_ID || '1:585040500995:web:c2e7829a5848d43d137136').trim(),
        measurementId: (env.FIREBASE_MEASUREMENT_ID || 'G-D0RF0CDKEN').trim(),
        databaseId: (env.FIREBASE_DATABASE_ID || '(default)').trim(),
      };
      const configured = Boolean(cfg.apiKey && cfg.authDomain && cfg.projectId && cfg.appId);
      return jsonResponse({ configured, config: configured ? cfg : null });
    }

    if (pathname === '/api/models' && request.method === 'GET') {
      const list = Object.values(profiles).map((p) => ({
        id: p.id,
        name: p.name,
        brand: p.brand,
        badge: p.badge,
        description: p.description,
        supportsSliders: p.engine === 'a',
        ttsModes: p.publicTtsModes,
        sttModes: p.publicSttModes,
        ready: Boolean(p.apiKey),
      }));
      return jsonResponse({ brand: 'Jarlab Flash', profiles: list });
    }

    if (pathname === '/api/health' && request.method === 'GET') {
      return jsonResponse({
        ok: true,
        brand: 'Jarlab Flash',
        models: Object.values(profiles).map((p) => ({ id: p.id, name: p.name, ready: Boolean(p.apiKey) })),
      });
    }

    const profileId = searchParams.get('profile') || 'jarvis-1.0';
    const profile = getProfile(profileId);

    // GET /api/voices (always falls back gracefully to built-in 36 voices — never shows error)
    if (pathname === '/api/voices' && request.method === 'GET') {
      const builtInVoices = JARVIS_1_1_VOICES.map((v) => ({
        voice_id: v.voice_id,
        name: v.name,
        gender: v.gender,
        age: v.age,
        labels: v.labels,
        preview_url: null,
      }));

      if (profile.engine === 'b' || !profile.apiKey) {
        return jsonResponse({ voices: builtInVoices });
      }

      try {
        const upstream = await fetchWithTimeout(`${ENGINE_A_BASE}/voices`, {
          headers: { 'xi-api-key': profile.apiKey, Accept: 'application/json' },
        }, 12000);
        if (!upstream.ok) {
          return jsonResponse({ voices: builtInVoices });
        }
        const data = await upstream.json();
        const voices = (data.voices || []).map((v) => {
          const gender = normalizeGender(v.labels?.gender);
          const age = normalizeAge(v.labels?.age);
          return {
            voice_id: v.voice_id,
            name: v.name,
            gender,
            age,
            labels: { gender, age, accent: v.labels?.accent || '', style: v.labels?.use_case || '' },
            preview_url: v.preview_url || null,
          };
        });
        if (!voices.length) return jsonResponse({ voices: builtInVoices });
        cachedEngineAVoices = voices.map((v) => ({ voice_id: v.voice_id, gender: v.gender }));
        return jsonResponse({ voices });
      } catch {
        return jsonResponse({ voices: builtInVoices });
      }
    }

    // POST /api/tts
    if (pathname === '/api/tts' && request.method === 'POST') {
      try {
        const body = await request.json();
        const targetProfile = getProfile(body.profile || profileId);
        const text = typeof body.text === 'string' ? body.text.trim() : '';
        const voiceId = typeof body.voice_id === 'string' ? body.voice_id.trim() : '';
        const emotionKey = typeof body.emotion === 'string' && EMOTION_DIRECTIONS[body.emotion] ? body.emotion : 'neutral';
        const emotionCfg = EMOTION_DIRECTIONS[emotionKey];
        const languageCode = typeof body.language === 'string' ? body.language.trim() : '';
        const ageFilter = typeof body.age === 'string' ? body.age.trim() : '';
        const genderFilter = typeof body.gender === 'string' ? body.gender.trim() : '';

        if (!text) return jsonResponse({ error: 'အသံပြောင်းရန် စာသား ရိုက်ထည့်ပေးပါ။' }, 400);

        const engineAKey = profiles['jarvis-1.0'].apiKey;
        const engineBKey = profiles['jarvis-1.1'].apiKey;
        const { spokenText, translated } = await translateTextIfNeeded(text, languageCode, engineBKey);
        const isBurmeseOutput = containsBurmese(spokenText);

        const tryEngineBTts = async () => {
          if (!engineBKey) return null;
          const isNativeClonedVoice = voiceId.startsWith('voice_') || voiceId.startsWith('voicekey_');
          const acousticClone = decodeClonedVoiceToken(voiceId);
          const persona = targetProfile.engine === 'b'
            ? (JARVIS_1_1_VOICES.find((v) => v.voice_id === voiceId) || pickPersonaForFilters(genderFilter, ageFilter))
            : pickPersonaForFilters(genderFilter, ageFilter);
          const targetVoice = isNativeClonedVoice
            ? voiceId
            : acousticClone
              ? acousticClone.baseVoice
              : persona.internalVoice;
          const langName = LANGUAGE_NAMES[languageCode] || (isBurmeseOutput ? 'Burmese (Myanmar)' : '');
          const styleParts = [
            isNativeClonedVoice
              ? 'natural speaking voice matching the speaker'
              : acousticClone
                ? acousticClone.stylePrompt
                : persona.personaPrompt.replace(/^Speak as\s+/i, '').replace(/\.$/, ''),
            emotionCfg.prompt.replace(/^Deliver\s+/i, '').replace(/\.$/, ''),
            langName && langName !== 'Auto-detect' ? `speaking ${langName} with native pronunciation` : '',
          ].filter(Boolean);

          const candidates = isNativeClonedVoice
            ? ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts', 'gemini-3.1-flash-tts-preview']
            : getRotatedCandidates('engineB_tts', MODEL_POOLS.engineB_tts);

          for (const candidateModel of candidates) {
            try {
              let rawBytes = null;
              let mimeType = 'audio/wav';

              // 2.5 preview TTS models use generateContent; 3.x TTS models use interactions API
              if (candidateModel.startsWith('gemini-2.5-')) {
                const attempt = await fetchWithTimeout(
                  `${ENGINE_B_FALLBACK}/${encodeURIComponent(candidateModel)}:generateContent`,
                  {
                    method: 'POST',
                    headers: { 'x-goog-api-key': engineBKey, 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      contents: [{ role: 'user', parts: [{ text: spokenText }] }],
                      generationConfig: {
                        responseModalities: ['AUDIO'],
                        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: targetVoice } } },
                      },
                    }),
                  },
                  45000
                );
                if (!attempt.ok) {
                  markModelCooldown(candidateModel, attempt.status);
                  continue;
                }
                const data = await attempt.json();
                const part = (data?.candidates?.[0]?.content?.parts || []).find((p) => p.inlineData?.data);
                if (!part) continue;
                mimeType = part.inlineData.mimeType || 'audio/L16;rate=24000';
                rawBytes = base64ToBytes(part.inlineData.data);
              } else {
                const attempt = await fetchWithTimeout(
                  ENGINE_B_TTS_URL,
                  {
                    method: 'POST',
                    headers: { 'x-goog-api-key': engineBKey, 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      model: candidateModel,
                      input: [{
                        type: 'user_input',
                        content: [{ type: 'text', text: spokenText, annotations: [{ type: 'speech_metadata', style: styleParts.join('; ') }] }],
                      }],
                      response_format: { type: 'audio' },
                      generation_config: { speech_config: [{ voice: targetVoice }] },
                    }),
                  },
                  45000
                );
                if (!attempt.ok) {
                  markModelCooldown(candidateModel, attempt.status);
                  continue;
                }
                const data = await attempt.json();
                const audioPart = (data.steps || [])
                  .filter((s) => s.type === 'model_output')
                  .flatMap((s) => s.content || [])
                  .filter((c) => c.type === 'audio' && c.data)
                  .pop();
                if (!audioPart) continue;
                mimeType = audioPart.mime_type || 'audio/wav';
                rawBytes = base64ToBytes(audioPart.data);
              }

              const isRiff = rawBytes.length >= 4 && rawBytes[0] === 0x52 && rawBytes[1] === 0x49 && rawBytes[2] === 0x46 && rawBytes[3] === 0x46;
              let finalBytes = rawBytes;
              let finalType = mimeType;
              if (!isRiff && (mimeType.toLowerCase().includes('pcm') || mimeType.toLowerCase().includes('l16'))) {
                const rateMatch = mimeType.match(/rate=(\d+)/i);
                finalBytes = pcmToWavBytes(rawBytes, rateMatch ? Number(rateMatch[1]) : 24000, 1, 16);
                finalType = 'audio/wav';
              }
              return { bytes: finalBytes, contentType: finalType };
            } catch {
              markModelCooldown(candidateModel, 502);
            }
          }
          return null;
        };

        const tryEngineATts = async () => {
          if (!engineAKey) return null;
          let resolvedVoiceId = voiceId.startsWith('el_')
            ? voiceId.slice(3)
            : (targetProfile.engine === 'a' ? voiceId : null);
          if (!resolvedVoiceId) resolvedVoiceId = await getFallbackEngineAVoiceId(engineAKey, genderFilter);
          if (!resolvedVoiceId) return null;

          const baseSpeed = clamp(body.speed, 0.7, 1.2, emotionCfg.speed);
          const voiceSettings = {
            stability: clamp(body.stability, 0, 1, emotionCfg.stability),
            similarity_boost: clamp(body.similarity_boost, 0, 1, 0.75),
            style: clamp(body.style, 0, 1, emotionCfg.style),
            use_speaker_boost: true,
            speed: ageFilter === 'elderly' ? Math.max(0.75, baseSpeed - 0.08) : baseSpeed,
          };

          const candidates = getRotatedCandidates('engineA_tts', MODEL_POOLS.engineA_tts);
          for (const candidateModel of candidates) {
            try {
              const attempt = await fetchWithTimeout(
                `${ENGINE_A_BASE}/text-to-speech/${encodeURIComponent(resolvedVoiceId)}`,
                {
                  method: 'POST',
                  headers: { 'xi-api-key': engineAKey, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
                  body: JSON.stringify({ text: spokenText, model_id: candidateModel, voice_settings: voiceSettings }),
                },
                20000
              );
              if (!attempt.ok) {
                markModelCooldown(candidateModel, attempt.status);
                continue;
              }
              return {
                bytes: new Uint8Array(await attempt.arrayBuffer()),
                contentType: attempt.headers.get('content-type') || 'audio/mpeg',
              };
            } catch {
              markModelCooldown(candidateModel, 502);
            }
          }
          return null;
        };

        const isElClone = voiceId.startsWith('el_');
        const isBuiltInPersona = JARVIS_1_1_VOICES.some((v) => v.voice_id === voiceId) || voiceId.startsWith('voice_') || voiceId.startsWith('voicekey_') || voiceId.startsWith('vfc_');
        const preferEngineB = !isElClone && (targetProfile.engine === 'b' || isBurmeseOutput || isBuiltInPersona);
        let ttsResult = preferEngineB ? await tryEngineBTts() : await tryEngineATts();
        if (!ttsResult) ttsResult = preferEngineB ? await tryEngineATts() : await tryEngineBTts();
        if (!ttsResult) return jsonResponse({ error: FRIENDLY_BUSY_MSG }, 503);

        return new Response(ttsResult.bytes, {
          status: 200,
          headers: {
            'Content-Type': ttsResult.contentType,
            'Cache-Control': 'no-store',
            'X-Was-Translated': String(translated),
            'X-Spoken-Text': encodeURIComponent(spokenText.slice(0, 500)),
          },
        });
      } catch {
        return jsonResponse({ error: FRIENDLY_BUSY_MSG }, 500);
      }
    }

    // POST /api/stt
    if (pathname === '/api/stt' && request.method === 'POST') {
      try {
        const arrayBuf = await request.arrayBuffer();
        if (!arrayBuf.byteLength) {
          return jsonResponse({ error: 'အသံဖိုင် မတွေ့ပါ။ အသံသွင်းပါ သို့မဟုတ် ဖိုင်တင်ပါ။' }, 400);
        }
        if (arrayBuf.byteLength > MAX_BODY_BYTES) {
          return jsonResponse({ error: 'အသံဖိုင် အရွယ်အစား 25MB ထက် ကျော်လွန်နေပါသည်။' }, 413);
        }

        const audioBytes = new Uint8Array(arrayBuf);
        const contentType = (request.headers.get('content-type') || 'audio/webm').split(';')[0].trim();
        const safeFilename = (searchParams.get('filename') || 'recording.webm').replace(/[^a-zA-Z0-9._-]/g, '_');
        const languageCode = (searchParams.get('language_code') || '').trim();
        const outputLanguage = (searchParams.get('output_language') || '').trim();
        const diarize = searchParams.get('diarize') === 'true';
        const tagAudioEvents = searchParams.get('tag_audio_events') !== 'false';
        const engineAKey = profiles['jarvis-1.0'].apiKey;
        const engineBKey = profiles['jarvis-1.1'].apiKey;

        const tryEngineBStt = async () => {
          if (!engineBKey) return null;
          const spokenLangName = LANGUAGE_NAMES[languageCode] || '';
          const targetLangName = LANGUAGE_NAMES[outputLanguage] || '';
          const instructions = [
            'Listen carefully to the audio and transcribe ONLY the exact words spoken.',
            'Do NOT invent, guess, or add any words or sentences that are not actually spoken in the audio.',
            spokenLangName && spokenLangName !== 'Auto-detect'
              ? `The speaker is speaking in ${spokenLangName}.`
              : 'Detect the spoken language automatically.',
            targetLangName && targetLangName !== 'Auto-detect'
              ? `Write the final output text strictly in ${targetLangName} using its native script (for example, Myanmar Unicode script for Burmese, Devanagari for Hindi, English for English).`
              : 'Write the transcription in the exact same language and native script that was spoken (e.g. Myanmar Unicode script if Burmese is spoken).',
            diarize ? 'If multiple speakers are present, label them (Speaker 1:, Speaker 2:).' : '',
            tagAudioEvents ? 'Only note clear non-speech sounds in parentheses if prominent.' : '',
            'Return ONLY the final text with zero explanations or extra notes.',
          ].filter(Boolean).join(' ');

          const payload = {
            contents: [{
              role: 'user',
              parts: [
                { text: instructions },
                { inlineData: { mimeType: contentType || 'audio/webm', data: bytesToBase64(audioBytes) } },
              ],
            }],
            generationConfig: { temperature: 0.0 },
          };

          const candidates = getRotatedCandidates('engineB_stt', MODEL_POOLS.engineB_stt);
          for (const candidateModel of candidates) {
            try {
              const upstream = await callEngineB(candidateModel, engineBKey, payload);
              const data = await upstream.json();
              const transcript = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
              if (!transcript) continue;
              return { text: transcript, language_code: outputLanguage || languageCode || 'auto', words: [] };
            } catch (e) {
              markModelCooldown(candidateModel, e.status || 500);
            }
          }
          return null;
        };

        const tryEngineAStt = async () => {
          if (!engineAKey) return null;
          const candidates = getRotatedCandidates('engineA_stt', MODEL_POOLS.engineA_stt);
          for (const candidateModel of candidates) {
            try {
              const formData = new FormData();
              formData.append('file', new Blob([audioBytes], { type: contentType }), safeFilename);
              formData.append('model_id', candidateModel);
              formData.append('diarize', String(diarize));
              formData.append('tag_audio_events', String(tagAudioEvents));
              formData.append('timestamps_granularity', 'word');
              if (languageCode) formData.append('language_code', languageCode);

              const upstream = await fetchWithTimeout(`${ENGINE_A_BASE}/speech-to-text`, {
                method: 'POST',
                headers: { 'xi-api-key': engineAKey },
                body: formData,
              }, 22000);
              if (!upstream.ok) {
                markModelCooldown(candidateModel, upstream.status);
                continue;
              }
              return await upstream.json();
            } catch {
              markModelCooldown(candidateModel, 502);
            }
          }
          return null;
        };

        const needsTranslationOrBurmese = Boolean(outputLanguage) || languageCode === 'mya' || !languageCode;
        const preferEngineBStt = profile.engine === 'b' || needsTranslationOrBurmese;
        let sttResult = preferEngineBStt ? await tryEngineBStt() : await tryEngineAStt();
        if (!sttResult) sttResult = preferEngineBStt ? await tryEngineAStt() : await tryEngineBStt();
        if (!sttResult) return jsonResponse({ error: FRIENDLY_BUSY_MSG }, 503);
        return jsonResponse(sttResult, 200);
      } catch {
        return jsonResponse({ error: FRIENDLY_BUSY_MSG }, 500);
      }
    }

    // POST /api/voice-clone — Clone user's own voice using Gemini Voice Replication
    if (pathname === '/api/voice-clone' && request.method === 'POST') {
      try {
        const engineBKey = profiles['jarvis-1.1'].apiKey;
        if (!engineBKey) return jsonResponse({ error: FRIENDLY_BUSY_MSG }, 503);

        const body = await request.json();
        const displayName = String(body.name || 'My Cloned Voice').trim().slice(0, 80);
        const audioBase64 = String(body.audioBase64 || '').trim();
        const mimeType = String(body.mimeType || 'audio/wav').trim();
        const consentBase64 = String(body.consentBase64 || audioBase64).trim();
        const consentMimeType = String(body.consentMimeType || mimeType).trim();

        if (!audioBase64) {
          return jsonResponse({ error: 'Voice Clone ပြုလုပ်ရန် အသံဖိုင် (သို့) အသံသွင်းချက် ထည့်သွင်းပေးပါ။' }, 400);
        }

        // 1) Try native Gemini Voice Replication (works automatically on Paid Tier 1+ keys)
        try {
          const upstream = await fetchWithTimeout(
            ENGINE_B_VOICES_URL,
            {
              method: 'POST',
              headers: { 'x-goog-api-key': engineBKey, 'Content-Type': 'application/json' },
              body: JSON.stringify({
                store: false,
                voice: {
                  model: 'gemini-3.8-flash-tts',
                  type: 'replicated',
                  display_name: displayName,
                  replicated: {
                    source_audio: { mime_type: mimeType, data: audioBase64 },
                    consent_audio: { mime_type: consentMimeType, data: consentBase64 },
                  },
                },
              }),
            },
            20000
          );
          if (upstream.ok) {
            const data = await upstream.json();
            const voiceKey = data.key || data.id || data.name;
            if (voiceKey) {
              return jsonResponse({ voice_id: voiceKey, name: displayName, mode: 'native', expire_time: data.expire_time || null });
            }
          }
        } catch {
          // Fall through
        }

        // 2) Try ElevenLabs Instant Voice Cloning (if key has voices_write + paid plan)
        const engineAKey = profiles['jarvis-1.0'].apiKey;
        if (engineAKey) {
          try {
            const wavBytes = base64ToBytes(audioBase64);
            const fd = new FormData();
            fd.append('name', displayName);
            fd.append('files', new Blob([wavBytes], { type: mimeType }), 'voice-sample.wav');
            fd.append('description', 'Voice FU cloned voice');
            const elRes = await fetchWithTimeout(`${ENGINE_A_BASE}/voices/add`, {
              method: 'POST',
              headers: { 'xi-api-key': engineAKey },
              body: fd,
            }, 20000);
            if (elRes.ok) {
              const elData = await elRes.json();
              if (elData.voice_id) {
                return jsonResponse({ voice_id: `el_${elData.voice_id}`, name: displayName, mode: 'native' });
              }
            }
          } catch {
            // Fall through to Acoustic Voice Profiling
          }
        }

        // 3) Multimodal Acoustic Voice Profiling (Free Tier closest-match approximation)
        const analysisPrompt = [
          'Listen carefully to the human speaker in this audio.',
          'Determine their exact biological gender (male/female), approximate age (child/young/adult/elderly), vocal pitch (high/medium/low), and speaking tone.',
          'Pick the SINGLE closest matching base voice from this exact list (you MUST match the speaker gender accurately):',
          'Female voices: Zephyr (bright young), Kore (clear adult), Leda (young/child), Aoede (warm melodious), Callirrhoe (natural casual), Autonoe (lively), Despina (smooth warm), Erinome (clear), Laomedeia (upbeat young), Achernar (soft gentle), Gacrux (mature), Pulcherrima (confident), Vindemiatrix (soft elderly/gentle), Sulafat (warm elderly/mature).',
          'Male voices: Puck (upbeat young/boy), Charon (steady adult), Fenrir (energetic young), Orus (firm mature/elderly), Enceladus (breathy mature/elderly), Iapetus (clear adult), Umbriel (friendly young), Algieba (smooth young), Algenib (raspy elderly), Rasalgethi (informative mature), Alnilam (deep firm adult), Schedar (even adult), Achird (friendly/boy), Zubenelgenubi (casual young), Sadachbia (lively young), Sadaltager (narrator adult).',
          'Return ONLY a compact JSON object: {"baseVoice":"<ExactName>","stylePrompt":"<1 concise sentence matching exact gender, age, pitch, timbre, and pace>"}',
        ].join(' ');

        const candidates = getRotatedCandidates('engineB_text', ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-flash-latest']);
        for (const candidateModel of candidates) {
          try {
            const upstream = await callEngineB(candidateModel, engineBKey, {
              contents: [{
                role: 'user',
                parts: [
                  { text: analysisPrompt },
                  { inlineData: { mimeType, data: audioBase64 } },
                ],
              }],
              generationConfig: { temperature: 0.1 },
            });
            const data = await upstream.json();
            const rawText = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
            if (!rawText) continue;
            const jsonMatch = rawText.match(/\{[\s\S]*\}/);
            const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : rawText);
            const baseVoice = VALID_STUDIO_VOICES.has(parsed.baseVoice) ? parsed.baseVoice : 'Kore';
            const stylePrompt = String(parsed.stylePrompt || 'natural expressive speaking voice').trim();
            const voiceToken = encodeClonedVoiceToken(baseVoice, stylePrompt);
            return jsonResponse({
              voice_id: voiceToken,
              name: displayName,
              mode: 'acoustic',
              baseVoice,
              stylePrompt,
            });
          } catch (e) {
            markModelCooldown(candidateModel, e.status || 500);
          }
        }

        return jsonResponse({ error: FRIENDLY_BUSY_MSG }, 502);
      } catch {
        return jsonResponse({ error: FRIENDLY_BUSY_MSG }, 500);
      }
    }

    return jsonResponse({ error: 'API endpoint မတွေ့ပါ။' }, 404);
  },
};
