import { DataSource } from 'typeorm';
import { Governorate } from '../entities/governorate.entity';
import { District } from '../entities/district.entity';
import { Market } from '../entities/market.entity';
import { AppVersion } from '../entities/app-version.entity';
import { Currency, AppUpdateType } from '@qatfa/shared-types';

/**
 * بذر البيانات المرجعية (محافظات/مديريات/أسواق/إصدار التطبيق).
 *
 * Idempotent لكل سجل على حدة: يتحقق من وجود السجل بمفتاح منطقي
 * (الاسم العربي/المنصة) قبل الإضافة، لذلك يمكن تشغيله بأمان أكثر من مرة
 * وعلى قاعدة تحتوي بيانات جزئية دون تكرار أو فشل.
 *
 * لا يُنفّذ تلقائياً عند إقلاع التطبيق — عبر `pnpm db:seed` فقط.
 */
export async function runDatabaseSeed(dataSource: DataSource) {
  const govRepo = dataSource.getRepository(Governorate);
  const districtRepo = dataSource.getRepository(District);
  const marketRepo = dataSource.getRepository(Market);
  const versionRepo = dataSource.getRepository(AppVersion);

  // 1. بذر المحافظات والأسواق الشعبية لليمن
  // ---------------------------------------------------------------------
  // 1. المحافظات (إضافة السجل الناقص فقط)
  // ---------------------------------------------------------------------
  const ensureGovernorate = async (nameAr: string, nameEn: string, currency: Currency) => {
    const existing = await govRepo.findOne({ where: { nameAr } });
    if (existing) return existing;
    return govRepo.save({ nameAr, nameEn, defaultCurrency: currency, isActive: true });
  };

  const sanaa = await ensureGovernorate("صنعاء (الأمانة)", "Sanaa", Currency.YER_OLD);
  const aden = await ensureGovernorate("عدن", "Aden", Currency.YER_NEW);

  // ---------------------------------------------------------------------
  // 2. المديريات (مفتاح منطقي: المحافظة + الاسم العربي)
  // ---------------------------------------------------------------------
  const ensureDistrict = async (governorateId: number, nameAr: string, nameEn: string) => {
    const existing = await districtRepo.findOne({ where: { governorateId, nameAr } });
    if (existing) return existing;
    return districtRepo.save({ governorateId, nameAr, nameEn, isActive: true });
  };

  const sabain = await ensureDistrict(sanaa.id, "مديرية السبعين", "Al-Sabain");
  const moeain = await ensureDistrict(sanaa.id, "مديرية معين", "Moeen");
  const sheikh = await ensureDistrict(aden.id, "الشيخ عثمان", "Sheikh Othman");

  // ---------------------------------------------------------------------
  // 3. الأسواق الشعبية (مفتاح منطقي: المديرية + الاسم العربي)
  // ---------------------------------------------------------------------
  const ensureMarket = async (
    districtId: number,
    nameAr: string,
    nameEn: string,
    centerLatitude: number,
    centerLongitude: number,
  ) => {
    const existing = await marketRepo.findOne({ where: { districtId, nameAr } });
    if (existing) return existing;
    return marketRepo.save({
      districtId,
      nameAr,
      nameEn,
      centerLatitude,
      centerLongitude,
      isActive: true,
    });
  };

  await ensureMarket(sabain.id, "سوق شميلة الشعبي", "Shumaila Market", 15.3182, 44.2254);
  await ensureMarket(moeain.id, "سوق مذبح وعلي محسن", "Ali Mohsen Market", 15.3694, 44.1782);
  await ensureMarket(
    sheikh.id,
    "سوق قات الشيخ عثمان المركزي",
    "Sheikh Othman Central Market",
    12.8687,
    44.9961,
  );

  // ---------------------------------------------------------------------
  // 4. إعدادات الإصدار الافتراضي (مفتاح منطقي: المنصة)
  // ---------------------------------------------------------------------
  const existingVersion = await versionRepo.findOne({ where: { platform: "android" } });
  if (!existingVersion) {
    await versionRepo.save({
      platform: "android",
      latestVersion: "1.0.0",
      latestBuildNumber: 1,
      minSupportedVersion: "1.0.0",
      minSupportedBuildNumber: 1,
      updateType: AppUpdateType.OPTIONAL,
      title: "مرحباً بك في منصة قطفة 🌿",
      releaseNotes:
        "الإصدار الأول الرسمي - استكشف أسواق القات في صنعاء وعدن وتواصل مع المقاوتية مباشرة.",
      downloadUrl: "https://cdn.qatfa.ye/releases/qatfa-v1.0.0.apk",
      apkSizeInBytes: 15200000,
      sha256:
        "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      telegramChannelUrl: "https://t.me/qatfa_app",
      telegramPostUrl: "https://t.me/qatfa_app/1",
      playStoreUrl:
        "https://play.google.com/store/apps/details?id=ye.qatfa.app",
      isActive: true,
    });
  }
}
