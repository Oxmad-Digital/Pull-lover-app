import { NextResponse } from "next/server";
import { connectDB } from "@/app/lib/db";
import Customer from "@/app/models/Customer";
import Order from "@/app/models/Order";
import { orderEmailFilter } from "@/app/lib/text";
import { requireAdmin } from "@/app/lib/auth";
import { eraseCustomerData, ErasureBlockedError } from "@/app/lib/gdpr";

// GET - Détails d'un client
export async function GET(req, { params }) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    await connectDB();

    // ✅ Correction Next.js 15 : On attend que params soit résolu
    const resolvedParams = await params;
    const id = resolvedParams.id;

    const customer = await Customer.findById(id);

    if (!customer) {
      return NextResponse.json(
        { success: false, message: "Client non trouvé dans la base" },
        { status: 404 }
      );
    }

    // Récupérer les commandes du client par son email
    const orders = await Order.find(orderEmailFilter(customer.email))
      .sort({ createdAt: -1 })
      .populate("products.product");


    return NextResponse.json({
      success: true,
      customer,
      orders,
    });

  } catch (error) {
    console.error("GET CUSTOMER ERROR:", error);
    return NextResponse.json(
      { success: false, message: error.message },
      { status: 500 }
    );
  }
}

// PUT - Modifier un client
export async function PUT(req, { params }) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    await connectDB();

    const { id } = await params; // ✅ Correction ici aussi
    const body = await req.json();

    // Seuls les champs éditables depuis l'admin sont acceptés
    const EDITABLE = ["firstname", "lastname", "email", "phone", "city", "address", "notes", "status"];
    const updates = Object.fromEntries(
      Object.entries(body || {}).filter(([key, value]) => EDITABLE.includes(key) && (value === null || typeof value === "string"))
    );

    const customer = await Customer.findByIdAndUpdate(
      id,
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!customer) {
      return NextResponse.json(
        { success: false, message: "Client non trouvé" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Client mis à jour",
      customer,
    });

  } catch (error) {
    console.error("PUT CUSTOMER ERROR:", error);
    return NextResponse.json(
      { success: false, message: error.message },
      { status: 500 }
    );
  }
}

// DELETE - Effacer les données d'un client (droit à l'effacement, RGPD)
// Compte, avis, fiche, identité et adresse dans les commandes : voir eraseCustomerData.
// Avec des commandes, ?action=anonymize confirme que la fiche sera anonymisée et non supprimée.
export async function DELETE(req, { params }) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    await connectDB();

    const { id } = await params;
    const action = new URL(req.url).searchParams.get("action");

    const customer = await Customer.findById(id);
    if (!customer) {
      return NextResponse.json({ success: false, message: "Client non trouvé" }, { status: 404 });
    }
    if (customer.status === "deleted") {
      return NextResponse.json({ success: false, message: "Ce client est déjà anonymisé." }, { status: 409 });
    }

    const ordersCount = await Order.countDocuments(orderEmailFilter(customer.email));
    if (ordersCount > 0 && action !== "anonymize") {
      return NextResponse.json(
        { success: false, message: "Action requise pour ce client avec commandes.", ordersCount },
        { status: 400 }
      );
    }

    const result = await eraseCustomerData(customer.email, { customerId: id });
    return NextResponse.json({
      success: true,
      message: result.customer === "anonymized" ? "Client anonymisé avec succès." : "Client supprimé avec succès",
      action: result.customer === "anonymized" ? "anonymized" : "deleted",
      ordersCount: result.orders,
      accountDeleted: result.account,
      reviewsDeleted: result.reviews,
    });
  } catch (error) {
    if (error instanceof ErasureBlockedError) {
      return NextResponse.json({ success: false, message: error.message }, { status: 409 });
    }
    console.error("DELETE CUSTOMER ERROR:", error);
    return NextResponse.json({ success: false, message: "Erreur serveur" }, { status: 500 });
  }
}
