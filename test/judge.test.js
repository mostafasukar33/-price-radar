// اختبارات الحكم على العرض بأرقام محسوبة باليد. التشغيل: node --test test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { judge, computeSummary, extractModel, sameModel, bannedWord, defaultSettings, cairoDay, unitInfo, scoreOf, matchesQuery, peerWorth, priceLevel, accessoryLike } from '../shared/judge.js';

const T = 20000;                       // رقم اليوم "النهارده"
const set = defaultSettings();         // أقل خصم حقيقي 15%، أقل تقييم ⭐4
const days = (from, to, price) => Array.from({ length: to - from + 1 }, (_, i) => [from + i, price]);
// 10 أيام: 5 بـ 1000 و 5 بـ 1100 → أقل 1000، أعلى 1100، متوسط 1050
const H1 = [...days(T - 10, T - 6, 1000), ...days(T - 5, T - 1, 1100)];
const obs = o => ({ pid: 'amazon:X', site: 'amazon', title: 'Sony WH-1000XM5 Headphones', inStock: true, rating: 4.6, trusted: null, ...o });
const run = (o, h, peers = [], s = set, cat = null) => judge(obs(o), computeSummary(h, T), h, peers, s, T, cat);

test('الملخص: أقل وأعلى ومتوسط 30 يوم (من غير النهارده)', () => {
  const S = computeSummary([...H1, [T, 1], [T - 40, 5]], T);   // سعر النهارده وسعر من 40 يوم مبيدخلوش
  assert.deepEqual({ n: S.n, min: S.min, max: S.max, avg: S.avg, pre: S.pre }, { n: 10, min: 1000, max: 1100, avg: 1050, pre: null });
});

test('🔥 لقطة: 850 أقل من أقل سعر (1000) وأقل من المتوسط 1050 بـ 19% (≥ 15%)', () => {
  const J = run({ price: 850 }, H1);
  assert.equal(J.verdict, 'hot');
  assert.equal(Math.round(J.realDisc * 100), 19);            // (1050-850)/1050 = 19.05%
  assert.ok(J.why.includes('✔ أرخص سعر من 10 أيام'));        // محدش نزل لـ 850 في الـ 10 أيام
  assert.ok(J.why.includes('✔ أقل من متوسط الشهر (1,050 ج) بـ 19%'));
});

test('مش 🔥 لو أقل من أقل سعر بس الفرق عن المتوسط أقل من 15%: 900 → ✅', () => {
  // 900 < 1000 بس 900 > 1050×0.85 = 892.5 → مش لقطة. 900 ≤ 1050×0.925 = 971.25 → كويس
  assert.equal(run({ price: 900 }, H1).verdict, 'good');
});

test('✅ كويس: 960 نزل نص النسبة (7.5%) تحت المتوسط', () => {
  const J = run({ price: 960 }, H1);                          // 960 ≤ 971.25
  assert.equal(J.verdict, 'good');
  assert.equal(Math.round(J.realDisc * 100), 9);             // 90/1050 = 8.57%
});

test('عادي: 980 فوق حد النص (971.25) → مش بيظهر', () => {
  assert.equal(run({ price: 980 }, H1).verdict, 'none');
});

test('«أرخص سعر من» بتظهر بس لو أقل من أقل سعر فعلاً (مش لو هو نفس السعر)', () => {
  assert.ok(!run({ price: 1000, was: 1600 }, H1).why.some(w => w.startsWith('✔ أرخص سعر')));
});

test('🚫 خصم وهمي: السعر المشطوب 1600 وعمرنا ما شفناه فوق 1100', () => {
  const J = run({ price: 1000, was: 1600 }, H1);             // الموقع كاتب 37.5%، الحقيقي 50/1050 = 4.8%
  assert.equal(J.verdict, 'ignored');
  assert.equal(J.reason, 'خصم وهمي: السعر المشطوب 1,600 ج وعمرنا ما شفناه أعلى من 1,100 ج (الحقيقي 5%)');
});

test('🚫 خصم وهمي: الخصم مكتوب بس السعر ده هو العادي', () => {
  const J = run({ price: 1050, was: 1100 * 1.2 }, H1, [], { ...set, minDisc: 15 });   // مشطوب 1320 > 1100 برضه
  assert.equal(J.verdict, 'ignored');
  const H2 = days(T - 10, T - 1, 1300);                       // السعر 1300 طول الوقت والمشطوب 1300 بالظبط
  const J2 = judge(obs({ price: 1100, was: 1300 }), computeSummary(H2, T), H2, [], set, T, null);
  // 1100 أقل من 1300 بـ 15.4% وأقل من أقل سعر → لقطة حقيقية (مش وهمي)
  assert.equal(J2.verdict, 'hot');
});

// السعر كان 1000 (10 أيام قبل الأسبوعين)، وبعدين علي لـ 1300 في الأسبوعين اللي فاتوا
const HIKE = [...days(T - 25, T - 16, 1000), ...days(T - 10, T - 1, 1300)];
test('الملخص بيكشف إن السعر علي قبل الخصم ويرجع للسعر اللي قبله', () => {
  const S = computeSummary(HIKE, T);
  assert.deepEqual({ n: S.n, min: S.min, max: S.max, avg: S.avg, pre: S.pre, hikeTo: S.hikeTo }, { n: 20, min: 1000, max: 1300, avg: 1150, pre: 1000, hikeTo: 1300 });
});

test('🚫 خصم وهمي: علّى من 1000 لـ 1300 ورجع 1050 "بخصم 30%"', () => {
  const J = run({ price: 1050, was: 1500 }, HIKE);            // بنقارن بـ 1000 مش بالمتوسط 1150 → الحقيقي 0%
  assert.equal(J.verdict, 'ignored');
  assert.equal(J.reason, 'خصم وهمي: السعر علي من 1,000 لـ 1,300 ج في الأسبوعين اللي فاتوا، والسعر دلوقتي 1,050 ج (خصم حقيقي 0% بس)');
});

test('🔥 بعد ما علي: 800 أقل من 1000 (اللي قبل ما يعلى) بـ 20%، والخصم المكتوب 47% مبالغ فيه', () => {
  const J = run({ price: 800, was: 1500 }, HIKE);
  assert.equal(J.verdict, 'hot');
  assert.ok(J.why.includes('⚠ الخصم اللي الموقع كاتبه (47%) مبالغ فيه والحقيقي 20%'));   // 700/1500 = 46.7%، 200/1000 = 20%
  assert.ok(J.why.includes('✔ أقل من السعر اللي كان قبل ما يعلى (1,000 ج) بـ 20%'));
});

test('📊 من غير تاريخ: 🔥 لو أرخص من موقع تاني بـ 10% بالظبط والبايع موثوق', () => {
  const J = run({ price: 900, trusted: true }, [], [{ site: 'noon', price: 1000 }]);   // 900 ≤ 1000×0.9
  assert.equal(J.verdict, 'hot');
  assert.equal(J.collecting, true);
  assert.deepEqual(J.why, ['✔ أرخص من نون بـ 100 ج', '✔ بايع موثوق (أمازون نفسه) ⭐4.6', '📊 لسه بنجمع سعره']);
});

test('📊 من غير تاريخ: أرخص بـ 9% بس (910 من 1000) → ✅ مش 🔥', () => {
  assert.equal(run({ price: 910, trusted: true }, [], [{ site: 'noon', price: 1000 }]).verdict, 'good');
});

test('📊 من غير تاريخ: أرخص بـ 10% بس البايع مش معروف → ✅ (أرخص موقع)', () => {
  assert.equal(run({ price: 900, trusted: null }, [], [{ site: 'noon', price: 1000 }]).verdict, 'good');
});

test('📊 من غير تاريخ ومش أرخص موقع → مش بيظهر، ونفس الموقع مبيتحسبش', () => {
  assert.equal(run({ price: 1000 }, [], [{ site: 'noon', price: 950 }]).verdict, 'none');
  assert.equal(run({ price: 500, trusted: true }, [], [{ site: 'amazon', price: 1000 }]).verdict, 'none');
});

test('الفلاتر: المخزن، الكلمات المتطنّشة، التقييم، أسعار القسم، البايع', () => {
  assert.equal(run({ price: 850, inStock: false }, H1).reason, 'مش موجود في المخزن');
  assert.equal(run({ price: 850, title: 'جراب ايفون 15 شفاف' }, H1).reason, 'فيه كلمة متطنّشة: «جراب»');
  assert.equal(run({ price: 850, title: 'iPhone 15 Clear Case' }, H1).reason, 'فيه كلمة متطنّشة: «جراب»');
  assert.equal(run({ price: 850, title: 'Apple iPhone 13 (Renewed)' }, H1).reason, 'فيه كلمة متطنّشة: «مستعمل»');
  assert.equal(run({ price: 850, rating: 3.8 }, H1).reason, 'التقييم ⭐3.8 أقل من ⭐4');
  assert.equal(run({ price: 850 }, H1, [], set, { on: true, min: null, max: 800 }).reason, 'أغلى من أعلى سعر حاطه للقسم (800 ج)');
  assert.equal(run({ price: 850 }, H1, [], set, { on: true, min: 900, max: null }).reason, 'أرخص من أقل سعر حاطه للقسم (900 ج)');
  assert.equal(run({ price: 850, trusted: false }, H1, [], { ...set, trustedOnly: true }).reason, 'البايع مش موثوق');
  assert.equal(run({ price: 850, trusted: true }, H1, [], { ...set, trustedOnly: true }).verdict, 'hot');
  // "Showcase" مش "case"
  assert.equal(bannedWord('Samsung Showcase TV', set.ban), null);
});

test('أقل خصم حقيقي 30%: نفس الـ 850 بقت ✅ مش 🔥', () => {
  // 850 ≤ 1050×0.7 = 735؟ لأ. 850 ≤ 1050×0.85 = 892.5 → كويس
  assert.equal(run({ price: 850 }, H1, [], { ...set, minDisc: 30 }).verdict, 'good');
});

test('كود الموديل والمساحة: مطابقة دقيقة بس', () => {
  const a = extractModel('Sony WH-1000XM5 Wireless Noise Cancelling Headphones, Black');
  const b = extractModel('سماعة سوني WH-1000XM5 لاسلكية بخاصية الغاء الضوضاء');
  assert.deepEqual(a, { codes: ['WH-1000XM5'], storage: null, cpu: [] });
  assert.ok(sameModel(a, b));
  const s256 = extractModel('Samsung Galaxy A55 5G, 8GB RAM, 256GB, SM-A556E');
  const s128 = extractModel('سامسونج جالاكسي A55 SM-A556E رام 8 جيجا 128 جيجا');
  assert.deepEqual(s256, { codes: ['SM-A556E'], storage: 256, cpu: [], k: 'galaxy a55 5g|256', r: 8 });
  assert.equal(s128.storage, 128);
  assert.equal(sameModel(s256, s128), false);                    // نفس الموديل بمساحة مختلفة
  assert.equal(sameModel(s256, extractModel('Galaxy SM-A556E 256GB Awesome Navy')), 'code');
  assert.equal(sameModel(s256, extractModel('Galaxy SM-A556E')), false);                 // واحد كاتب المساحة والتاني لأ
  assert.deepEqual(extractModel('Lenovo IdeaPad Slim 3 15IRH8 i5-13420H 16GB 512GB SSD RTX4050'), { codes: ['15IRH8'], storage: 512, cpu: ['13420H'] });
  // دقة الشاشة وويندوز والمعالج مش موديل: لابتوبين مختلفين مكتوب فيهم 1920X1080 مش نفس الموديل
  assert.deepEqual(extractModel('ديل لابتوب فوسترو 3530 بشاشة 15.6 بوصة بدقة Full HD (1920X1080)، معالج انتل كور i7-1355U').codes, []);
  assert.deepEqual(extractModel('Dell Latitude 3450 Laptop 14 inch FHD 1920x1080 Intel Core Ultra 5 125U 16GB 512GB SSD Win11').codes, []);
  assert.deepEqual(extractModel('Smart TV 55 inch 4K UHD 3840x2160 HDR10 Android').codes, []);
  assert.deepEqual(extractModel('Lenovo V15 G4 Celeron N4500 Core5-120U Helio-G99 Wifi Router AX3000 PD20W').codes, []);
  assert.deepEqual(extractModel('HP Victus 15-fa1093dx RTX4050 1920x1080 Win 11').codes, ['15-FA1093DX']);
  // المعالج مش موديل، ونفس الموديل بمعالج مختلف مش نفس المنتج
  assert.deepEqual(extractModel('ديل لابتوب لاتيتيود 3450 بدقة Full HD (1920X1080)، مع معالج إنتل كور ألترا 7-155U/ذاكرة 16 جيجابايت DDR5/512 جيجابايت SSD').codes, []);
  const p7 = extractModel('ديل لابتوب برو 16 PC16250 مع معالج Core Ultra 7-265U/16GB DDR5/512GB'), p5 = extractModel('Dell Pro 16 PC16250 Laptop Intel Core Ultra 5 235U 16GB 512GB SSD');
  assert.deepEqual(p7.cpu, ['265U']); assert.deepEqual(p5.cpu, ['235U']);
  assert.equal(sameModel(p7, p5), false);
  assert.equal(sameModel(p7, extractModel('Dell Pro 16 PC16250 Core Ultra 7 265U 512GB SSD')), 'code');
  assert.equal(sameModel(p7, extractModel('Dell Pro 16 PC16250 512GB SSD')), 'code');   // واحد مش كاتب المعالج: بنعتمد على الموديل والمساحة
  assert.deepEqual(extractModel('Lenovo IdeaPad i7-1355U R7-7840HS 13620H').cpu, ['1355U', '7840HS', '13620H']);
  assert.deepEqual(extractModel('JBL Tune 520BT').cpu, []);
  assert.deepEqual(extractModel('Apple iPhone 15 Pro Max 256GB'), { codes: [], storage: 256, cpu: [], k: 'iphone 15 pro max|256' });
  assert.ok(sameModel(extractModel('قلاية هوائية فيليبس HD9252 سعة 4.1 لتر، 1400 وات'), extractModel('Philips Essential Airfryer HD9252/90, 4.1L, 1400W')));   // مفيش كود → مفيش مقارنة
});

test('اسم الموبايل: نفس الموبايل بالعربي والإنجليزي، ومش نفسه لو المساحة أو النوع أو الرامات مختلفة', () => {
  const en = extractModel('Samsung Galaxy A55 5G, 8GB RAM, 256GB'), ar = extractModel('سامسونج جالاكسي A55 5G رام 8 جيجا 256 جيجا');
  assert.equal(sameModel(en, ar), 'name');
  assert.equal(sameModel(extractModel('Samsung Galaxy A55 5G, 8GB RAM, 256GB, SM-A556E'), extractModel('Galaxy SM-A556E 256GB')), 'code');
  assert.equal(sameModel(en, extractModel('Samsung Galaxy A55 5G 128GB 8GB RAM')), false);              // مساحة تانية
  assert.equal(sameModel(en, extractModel('Samsung Galaxy A55 5G 256GB 12GB RAM')), false);             // رامات تانية
  assert.equal(sameModel(extractModel('iPhone 15 256GB'), extractModel('ابل ايفون 15 برو 256 جيجا')), false);   // برو ≠ العادي
  assert.equal(sameModel(extractModel('Galaxy A15 5G 128GB'), extractModel('Galaxy A15 128GB')), false);        // 5G ≠ 4G
  assert.equal(sameModel(extractModel('ايفون 15 برو ماكس 256 جيجا'), extractModel('Apple iPhone 15 Pro Max 256GB Natural Titanium')), 'name');
  assert.equal(extractModel('Oppo Reno 11 F 5G 256GB').k, undefined);     // حرف مش معروف بعد الرقم = منطلّعش اسم
  assert.equal(extractModel('جراب ايفون 15 برو ماكس 256').k, undefined);   // إكسسوار
  assert.equal(extractModel('iPhone 15 Pro Max').k, undefined);            // من غير مساحة
  assert.equal(extractModel('Galaxy Tab S9 128GB').k, undefined);          // تابلت
});

test('سعر الكيلو واللتر والحتة', () => {
  assert.deepEqual(unitInfo('زيت عباد الشمس كريستال 1.6 لتر'), { k: 'l', q: 1.6 });
  assert.deepEqual(unitInfo('نسكافيه كلاسيك 200 جم × 2'), { k: 'kg', q: 0.4 });
  assert.deepEqual(unitInfo('Nescafe Gold 190g Pack of 3'), { k: 'kg', q: 0.57 });
  assert.deepEqual(unitInfo('مياه 6 × 1.5 لتر'), { k: 'l', q: 9 });
  assert.deepEqual(unitInfo('Pampers Baby Dry Size 4, 64 Diapers'), { k: 'pc', q: 64 });
  assert.deepEqual(unitInfo('Lipton Yellow Label Tea 100 Bags x 2g'), { k: 'pc', q: 100 });   // وزن الفتلة مش وزن العلبة
  assert.deepEqual(unitInfo('Fairy 650 ml'), { k: 'l', q: 0.65 });
  assert.equal(unitInfo('سماعة سوني WH-1000XM5'), null);
});

test('الدرجة من 10', () => {
  // خصم حقيقي 30% (5) + أرخص سعر في الشهر (1) + بايع موثوق (1) + تقييم عالي (0.5) + 1 = 8.5
  assert.equal(scoreOf({ hasHistory: true, realDisc: 0.3, lowest: true, trusted: true, rating: 4.6, count: 900 }), 8.5);
  // جديد علينا بس أرخص من موقع تاني بـ 12% (0.5 + 2) والبايع موثوق (1) + 1 = 4.5
  assert.equal(scoreOf({ hasHistory: false, peerGap: 0.12, trusted: true, rating: 4.2 }), 4.5);
  // خصم الموقع بس ومبالغ فيه وتقييم واطي
  assert.equal(scoreOf({ hasHistory: true, realDisc: 0.03, shownDisc: 0.4, inflated: true, rating: 3.8 }), 1);
  assert.equal(scoreOf({ hasHistory: true, realDisc: 0.9, lowest: true, peerGap: 0.5, trusted: true, rating: 5, count: 100 }), 10);
  assert.equal(run({ price: 850 }, H1).score, 5);   // 19% (3.17) + أرخص سعر (1) + تقييم 4.6 من غير عدد = 5.17 → 5
});

test('البحث بالاسم', () => {
  assert.ok(matchesQuery('Apple iPhone 15 Pro Max 256GB', 'ايفون 15'));
  assert.ok(matchesQuery('ابل ايفون 15 برو 128 جيجا', 'iphone 15 pro'));
  assert.equal(matchesQuery('Apple iPhone 16 Pro 256GB', 'ايفون 15'), false);
  assert.equal(matchesQuery('Apple iPhone 15 Pro', 'ايفون 1'), false);
  // كل محل بيكتبها بطريقته: كيلو/كجم/KG، توشيبا/Toshiba، سماعات/سماعة، تلاجة/ثلاجة، والفاصلة العربي
  assert.ok(matchesQuery('غسالة ملابس توشيبا فوق اوتوماتيك، تحميل علوي، 8 كجم، فضي - TW-BK90S2', 'غسالة توشيبا 8 كيلو'));
  assert.ok(matchesQuery('Toshiba Washing Machine 8 KG TW-BK90S2', 'غسالة توشيبا 8 كيلو'));
  assert.ok(matchesQuery('غسالة توشيبا فوق اوتوماتيك 8كجم', 'غسالة توشيبا 8 كيلو'));
  assert.equal(matchesQuery('غسالة ملابس توشيبا 8.5 كجم', 'غسالة توشيبا 8 كيلو'), false);   // 8.5 مش 8
  assert.equal(matchesQuery('غسالة توشيبا 18 كيلو', 'غسالة توشيبا 8 كيلو'), false);
  assert.ok(matchesQuery('سماعة اذن سوني سلكية بميكرفون - MDR-E9LP', 'سماعات سوني'));
  assert.ok(matchesQuery('ثلاجة شارب 18 قدم', 'تلاجة شارب'));
});

test('اليوم بتوقيت القاهرة', () => {
  // 22:30 UTC يوم 2 ديسمبر = 00:30 يوم 3 ديسمبر في القاهرة
  assert.equal(cairoDay(Date.UTC(2026, 11, 2, 22, 30)), Date.UTC(2026, 11, 3) / 864e5);
  assert.equal(cairoDay(Date.UTC(2026, 11, 2, 21, 30)), Date.UTC(2026, 11, 2) / 864e5);
});

test('الفرق بين المواقع لازم يستاهل: 3% (ومش أقل من 15 ج)، و250 ج كفاية في الغالي', () => {
  assert.equal(peerWorth(2995, 2999), false);          // 4 جنيه
  assert.equal(peerWorth(970, 1000), true);            // 3% بالظبط
  assert.equal(peerWorth(975, 1000), false);
  assert.equal(peerWorth(240, 260), true);             // 20 جنيه (3% = 7.8 بس أقل حاجة 15)
  assert.equal(peerWorth(250, 260), false);
  assert.equal(peerWorth(25750, 26000), true);         // 250 جنيه في حاجة بـ 26 ألف
  assert.equal(run({ price: 2995, trusted: true }, [], [{ site: 'noon', price: 2999 }]).verdict, 'none');
  assert.ok(!run({ price: 2995 }, [], [{ site: 'noon', price: 2999 }]).why.some(w => w.includes('أرخص من')));
});

test('Prime: موثوق وأعلى من أي بايع موثوق في الدرجة، وبيعدّي «بايع موثوق بس»', () => {
  const J = run({ price: 900, prime: true }, [], [{ site: 'noon', price: 1000 }]);
  assert.equal(J.verdict, 'hot');
  assert.ok(J.why.includes('✔ Prime: أمازون بيشحنه ويضمن الرجوع ⭐4.6'));
  assert.equal(scoreOf({ prime: true }) - scoreOf({ trusted: true }), 0.5);
  assert.equal(run({ price: 900, prime: true }, [], [{ site: 'noon', price: 1000 }], { ...set, trustedOnly: true }).verdict, 'hot');
});

test('الإكسسوار مش نفس الجهاز حتى لو نفس كود الموديل', () => {
  const tv = extractModel('LG 55NU850B6LA Smart TV'), remote = extractModel('جهاز تحكم عن بعد بديل لتلفزيون ال جي 55NU850B6LA');
  assert.equal(remote.a, 1); assert.equal(sameModel(tv, remote), false);
  assert.equal(accessoryLike('LG تلفزيون إل جي نانو مع جهاز تحكم عن بعد سحري 55NU850B6LA'), false);
  assert.equal(accessoryLike('ايفون 15 برو بدون شاحن 256 جيجا'), false);
  assert.equal(accessoryLike('Spigen case for Samsung Galaxy S24 Ultra'), true);
  assert.equal(sameModel(extractModel('جراب لسماعة سوني WH-CH720N'), extractModel('Sony WH-CH720N Headphones')), false);
});

test('رخيص / عادي / غالي', () => {
  const S = { n: 10, min: 1000, max: 1200, avg: 1100 };
  assert.equal(priceLevel(990, S, null).lv, 'low');                  // أقل سعر شفناه
  assert.equal(priceLevel(1040, S, null).lv, 'low');                 // أقل من العادي بـ 5%
  assert.equal(priceLevel(1100, S, null).lv, 'mid');
  assert.equal(priceLevel(1100, S, null).why, 'سعره العادي حوالي 1,100 ج، ونزل لـ 1,000 ج قبل كده');
  assert.equal(priceLevel(1160, S, null).lv, 'high');
  assert.deepEqual(priceLevel(1100, S, { site: 'noon', price: 1000 }), { lv: 'high', why: 'أرخص في نون بـ 100 ج', lo: 1000, hi: 1200, avg: 1100 });
  assert.equal(priceLevel(900, null, { site: 'noon', price: 1000 }).lv, 'low');
  assert.equal(priceLevel(995, null, { site: 'noon', price: 1000 }).lv, 'mid');
  assert.equal(priceLevel(1000, null, null), null);
  assert.equal(priceLevel(1000, { n: 5, min: 1000, max: 1000, avg: 1000 }, null).lv, 'mid');   // سعر ثابت = عادي مش رخيص
});
