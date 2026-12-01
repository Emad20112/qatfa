import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:url_launcher/url_launcher.dart';

/// مساعد الربط المباشر بواتساب مع توليد أكواد ورسائل الحجز المجهزة
/// (WhatsApp Structured Booking Helper)
class WhatsAppBookingHelper {
  WhatsAppBookingHelper._();

  /// تجهيز رقم الهاتف اليمني بالصيغة الدولية المعتمدة لدى واتساب (967XXXXXXXXX)
  static String formatYemeniPhoneNumber(String rawNumber) {
    String cleanNumber = rawNumber.replaceAll(RegExp(r'\D'), '');

    // إزالة أصفار البداية الدولية
    if (cleanNumber.startsWith('00967')) {
      cleanNumber = cleanNumber.substring(2);
    } else if (cleanNumber.startsWith('0')) {
      cleanNumber = '967${cleanNumber.substring(1)}';
    } else if (!cleanNumber.startsWith('967')) {
      cleanNumber = '967$cleanNumber';
    }

    return cleanNumber;
  }

  /// توليد كود حجز منظم ومميز يسهل حفظه وتتبعه بين المشتري والمقاوتي
  /// [F1]: يُفضل دائماً استخدام كود الحجز الموثق المولد من الخادم (referenceCode)
  @Deprecated(
    'Use server-generated referenceCode from booking request where available',
  )
  static String generateBookingCode(String sourceId, {DateTime? date}) {
    final now = date ?? DateTime.now();
    final cleanId = sourceId.toUpperCase().replaceAll(RegExp(r'[^A-Z0-9]'), '');
    final suffix = cleanId.isNotEmpty
        ? cleanId
        : now.millisecondsSinceEpoch.toString().substring(8);
    return 'QTF-${now.year}-$suffix';
  }

  /// بناء نص رسالة الحجز التلقائية المجهزة للقطفة المعروضة
  static String buildDropBookingMessage({
    required String bookingCode,
    required String dropTitle,
    required String qatType,
    required String qualityGrade,
    required String price,
    required String sellerName,
    required String marketName,
    String? stallLocation,
    String? harvestTime,
    String? buyerName,
    String? buyerPhone,
  }) {
    final buffer = StringBuffer();
    buffer.writeln('السلام عليكم ورحمة الله وبركاته يا غالي 🌿');
    buffer.writeln('أود الاستفسار وتأكيد حجز القطفة المعروضة عبر تطبيق قطفة:');
    buffer.writeln('');
    buffer.writeln('🔖 كود الحجز: $bookingCode');
    buffer.writeln('🌱 القطفة: $dropTitle');
    buffer.writeln('🌿 النوع والجودة: $qatType ($qualityGrade)');
    buffer.writeln('💰 السعر المعروض: $price');
    final marketDisplay = marketName.startsWith('سوق')
        ? marketName
        : 'سوق $marketName';
    buffer.writeln('📍 مفرش المقاوتي: $sellerName - $marketDisplay');
    if (stallLocation != null && stallLocation.trim().isNotEmpty) {
      buffer.writeln('🏷️ موقع المفرش: $stallLocation');
    }
    if (harvestTime != null && harvestTime.trim().isNotEmpty) {
      buffer.writeln('⏰ وقت القطف: $harvestTime');
    }
    if (buyerName != null && buyerName.trim().isNotEmpty) {
      buffer.writeln('👤 اسم المشتري: $buyerName');
    }
    if (buyerPhone != null && buyerPhone.trim().isNotEmpty) {
      buffer.writeln('📱 هاتف المشتري: $buyerPhone');
    }
    buffer.writeln('');
    buffer.writeln(
      'هل القطفة لا زالت متوفرة وجاهزة للاستلام المباشر كاش من المفرش؟',
    );

    return buffer.toString();
  }

  /// بناء نص رسالة المتابعة لحجز مؤكد أو قيد التنفيذ
  static String buildBookingFollowupMessage({
    required String bookingCode,
    required String title,
    required String sellerName,
    required String marketName,
    required String stallNumber,
    required String price,
    required String quantity,
    required String expectedTimeText,
    String? buyerName,
    String? buyerPhone,
  }) {
    final buffer = StringBuffer();
    buffer.writeln('السلام عليكم ورحمة الله وبركاته يا غالي 🌿');
    buffer.writeln('أتابع معك بخصوص حجز القطفة عبر تطبيق قطفة:');
    buffer.writeln('');
    buffer.writeln('🔖 كود الحجز: $bookingCode');
    buffer.writeln('🌱 القطفة: $title');
    buffer.writeln('📦 الكمية: $quantity');
    buffer.writeln('💰 السعر المتفق عليه: $price');
    buffer.writeln('📍 المفرش: $sellerName ($marketName - $stallNumber)');
    buffer.writeln('⏰ موعد الاستلام المتوقع: $expectedTimeText');
    if (buyerName != null && buyerName.trim().isNotEmpty) {
      buffer.writeln('👤 اسم المشتري: $buyerName');
    }
    if (buyerPhone != null && buyerPhone.trim().isNotEmpty) {
      buffer.writeln('📱 هاتف المشتري: $buyerPhone');
    }
    buffer.writeln('');
    buffer.writeln('أنا في طريقي إليكم للاستلام، هل القطفة جاهزة بالمفرش؟');

    return buffer.toString();
  }

  /// فتح محادثة الواتساب فورياً مع المقاوتي بالرسالة المجهزة
  static Future<bool> launchWhatsApp({
    required String phoneNumber,
    required String message,
  }) async {
    // في بيئة الاختبارات نتفادى قنوات المنصة الحقيقية
    if (!kIsWeb && Platform.environment.containsKey('FLUTTER_TEST')) {
      return true;
    }

    final cleanNumber = formatYemeniPhoneNumber(phoneNumber);
    final encodedMessage = Uri.encodeComponent(message);

    // الرابط المباشر لتطبيق واتساب مع الرابط الاحتياطي للويب
    final appUri = Uri.parse(
      'whatsapp://send?phone=$cleanNumber&text=$encodedMessage',
    );
    final webUri = Uri.parse('https://wa.me/$cleanNumber?text=$encodedMessage');

    try {
      if (await canLaunchUrl(appUri)) {
        return await launchUrl(appUri, mode: LaunchMode.externalApplication);
      } else if (await canLaunchUrl(webUri)) {
        return await launchUrl(webUri, mode: LaunchMode.externalApplication);
      }
    } catch (_) {
      try {
        return await launchUrl(webUri, mode: LaunchMode.externalApplication);
      } catch (_) {
        return false;
      }
    }
    return false;
  }
}
