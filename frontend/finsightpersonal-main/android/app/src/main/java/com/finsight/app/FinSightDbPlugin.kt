package com.finsight.app

import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.JSObject
import com.getcapacitor.JSArray
import com.finsight.app.data.AppDatabase
import com.finsight.app.data.entities.*
import kotlinx.coroutines.*
import org.json.JSONObject
import java.util.UUID

@CapacitorPlugin(name = "FinSightDb")
class FinSightDbPlugin : Plugin() {

    private lateinit var db: AppDatabase
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun load() {
        db = AppDatabase.getInstance(context)
    }

    // ──────────────── Transactions ────────────────

    @PluginMethod
    fun listTransactions(call: PluginCall) {
        val limit = call.getInt("limit", 5000) ?: 5000
        scope.launch {
            try {
                val txns = db.transactionDao().getAll(limit)
                val arr = JSArray()
                txns.forEach { arr.put(txnToJson(it)) }
                val ret = JSObject()
                ret.put("transactions", arr)
                call.resolve(ret)
            } catch (e: Exception) {
                call.reject("Failed to list transactions", e.message)
            }
        }
    }

    @PluginMethod
    fun addTransaction(call: PluginCall) {
        val txnObj = call.getObject("transaction") ?: run {
            call.reject("Missing transaction"); return
        }
        scope.launch {
            try {
                val entity = jsonToTxn(txnObj)
                db.transactionDao().insert(entity)
                val ret = JSObject()
                ret.put("transaction", txnToJson(entity))
                call.resolve(ret)
            } catch (e: Exception) {
                call.reject("Failed to add transaction", e.message)
            }
        }
    }

    @PluginMethod
    fun updateTransaction(call: PluginCall) {
        val txnObj = call.getObject("transaction") ?: run {
            call.reject("Missing transaction"); return
        }
        scope.launch {
            try {
                val entity = jsonToTxn(txnObj)
                db.transactionDao().update(entity)
                val ret = JSObject()
                ret.put("transaction", txnToJson(entity))
                call.resolve(ret)
            } catch (e: Exception) {
                call.reject("Failed to update transaction", e.message)
            }
        }
    }

    @PluginMethod
    fun deleteTransaction(call: PluginCall) {
        val id = call.getString("id") ?: run {
            call.reject("Missing id"); return
        }
        scope.launch {
            try {
                db.transactionDao().deleteById(id)
                call.resolve()
            } catch (e: Exception) {
                call.reject("Failed to delete transaction", e.message)
            }
        }
    }

    // ──────────────── Budgets ────────────────

    @PluginMethod
    fun listBudgets(call: PluginCall) {
        val month = call.getString("month")
        scope.launch {
            try {
                val budgets = if (month != null) {
                    db.budgetDao().getByMonth(month)
                } else {
                    db.budgetDao().getAll()
                }
                val arr = JSArray()
                budgets.forEach { arr.put(budgetToJson(it)) }
                val ret = JSObject()
                ret.put("budgets", arr)
                call.resolve(ret)
            } catch (e: Exception) {
                call.reject("Failed to list budgets", e.message)
            }
        }
    }

    @PluginMethod
    fun addBudget(call: PluginCall) {
        val budgetObj = call.getObject("budget") ?: run {
            call.reject("Missing budget"); return
        }
        scope.launch {
            try {
                val entity = jsonToBudget(budgetObj)
                db.budgetDao().insert(entity)
                val ret = JSObject()
                ret.put("budget", budgetToJson(entity))
                call.resolve(ret)
            } catch (e: Exception) {
                call.reject("Failed to add budget", e.message)
            }
        }
    }

    @PluginMethod
    fun updateBudget(call: PluginCall) {
        val budgetObj = call.getObject("budget") ?: run {
            call.reject("Missing budget"); return
        }
        scope.launch {
            try {
                val entity = jsonToBudget(budgetObj)
                db.budgetDao().update(entity)
                val ret = JSObject()
                ret.put("budget", budgetToJson(entity))
                call.resolve(ret)
            } catch (e: Exception) {
                call.reject("Failed to update budget", e.message)
            }
        }
    }

    @PluginMethod
    fun deleteBudget(call: PluginCall) {
        val id = call.getString("id") ?: run {
            call.reject("Missing id"); return
        }
        scope.launch {
            try {
                db.budgetDao().deleteById(id)
                call.resolve()
            } catch (e: Exception) {
                call.reject("Failed to delete budget", e.message)
            }
        }
    }

    // ──────────────── Accounts ────────────────

    @PluginMethod
    fun listAccounts(call: PluginCall) {
        scope.launch {
            try {
                val accounts = db.accountDao().getActive()
                val arr = JSArray()
                accounts.forEach { arr.put(accountToJson(it)) }
                val ret = JSObject()
                ret.put("accounts", arr)
                call.resolve(ret)
            } catch (e: Exception) {
                call.reject("Failed to list accounts", e.message)
            }
        }
    }

    @PluginMethod
    fun addAccount(call: PluginCall) {
        val accObj = call.getObject("account") ?: run {
            call.reject("Missing account"); return
        }
        scope.launch {
            try {
                val entity = jsonToAccount(accObj)
                db.accountDao().insert(entity)
                val ret = JSObject()
                ret.put("account", accountToJson(entity))
                call.resolve(ret)
            } catch (e: Exception) {
                call.reject("Failed to add account", e.message)
            }
        }
    }

    @PluginMethod
    fun updateAccount(call: PluginCall) {
        val accObj = call.getObject("account") ?: run {
            call.reject("Missing account"); return
        }
        scope.launch {
            try {
                val entity = jsonToAccount(accObj)
                db.accountDao().update(entity)
                val ret = JSObject()
                ret.put("account", accountToJson(entity))
                call.resolve(ret)
            } catch (e: Exception) {
                call.reject("Failed to update account", e.message)
            }
        }
    }

    @PluginMethod
    fun deleteAccount(call: PluginCall) {
        val id = call.getString("id") ?: run {
            call.reject("Missing id"); return
        }
        scope.launch {
            try {
                db.accountDao().deleteById(id)
                call.resolve()
            } catch (e: Exception) {
                call.reject("Failed to delete account", e.message)
            }
        }
    }

    // ──────────────── Settings ────────────────

    @PluginMethod
    fun getSetting(call: PluginCall) {
        val key = call.getString("key") ?: run {
            call.reject("Missing key"); return
        }
        scope.launch {
            try {
                val value = db.appSettingDao().getValue(key)
                val ret = JSObject()
                ret.put("value", value)
                call.resolve(ret)
            } catch (e: Exception) {
                call.reject("Failed to get setting", e.message)
            }
        }
    }

    @PluginMethod
    fun setSetting(call: PluginCall) {
        val key = call.getString("key") ?: run {
            call.reject("Missing key"); return
        }
        val value = call.getString("value") ?: run {
            call.reject("Missing value"); return
        }
        scope.launch {
            try {
                db.appSettingDao().set(AppSettingEntity(key = key, value = value))
                call.resolve()
            } catch (e: Exception) {
                call.reject("Failed to set setting", e.message)
            }
        }
    }

    // ──────────────── Net Worth ────────────────

    @PluginMethod
    fun getNetWorth(call: PluginCall) {
        scope.launch {
            try {
                val netWorth = db.accountDao().getNetWorth()
                val ret = JSObject()
                ret.put("netWorth", netWorth)
                call.resolve(ret)
            } catch (e: Exception) {
                call.reject("Failed to get net worth", e.message)
            }
        }
    }

    // ──────────────── JSON ↔ Entity helpers ────────────────

    private fun txnToJson(e: TransactionEntity): JSObject {
        return JSObject().apply {
            put("id", e.id)
            put("amount", e.amount)
            put("type", e.type)
            put("category", e.category)
            put("merchant", e.merchant)
            put("merchantRaw", e.merchantRaw)
            put("description", e.description)
            put("date", e.date)
            put("source", e.source)
            put("enrichmentStatus", e.enrichmentStatus)
            put("llmConfidence", e.llmConfidence)
            put("notes", e.notes)
            put("accountId", e.accountId)
            put("createdAt", e.createdAt)
            put("updatedAt", e.updatedAt)
        }
    }

    private fun jsonToTxn(obj: JSObject): TransactionEntity {
        val now = System.currentTimeMillis()
        return TransactionEntity(
            id = obj.getString("id") ?: UUID.randomUUID().toString(),
            amount = obj.optDoubleOrNull("amount") ?: 0.0,
            type = obj.getString("type") ?: "debit",
            category = obj.getString("category") ?: "other",
            merchant = obj.getString("merchant") ?: "",
            merchantRaw = obj.getString("merchantRaw") ?: "",
            description = obj.getString("description") ?: "",
            date = obj.getString("date") ?: "",
            source = obj.getString("source") ?: "manual",
            enrichmentStatus = obj.getString("enrichmentStatus") ?: "skipped",
            llmConfidence = obj.optDoubleOrNull("llmConfidence") ?: 0.0,
            notes = obj.getString("notes") ?: "",
            accountId = obj.getString("accountId"),
            createdAt = obj.optLongOrNull("createdAt") ?: now,
            updatedAt = now
        )
    }

    private fun budgetToJson(e: BudgetEntity): JSObject {
        return JSObject().apply {
            put("id", e.id)
            put("category", e.category)
            put("amount", e.amount)
            put("month", e.month)
            put("createdAt", e.createdAt)
            put("updatedAt", e.updatedAt)
        }
    }

    private fun jsonToBudget(obj: JSObject): BudgetEntity {
        val now = System.currentTimeMillis()
        return BudgetEntity(
            id = obj.getString("id") ?: UUID.randomUUID().toString(),
            category = obj.getString("category") ?: "other",
            amount = obj.optDoubleOrNull("amount") ?: 0.0,
            month = obj.getString("month") ?: "",
            createdAt = obj.optLongOrNull("createdAt") ?: now,
            updatedAt = now
        )
    }

    private fun accountToJson(e: AccountEntity): JSObject {
        return JSObject().apply {
            put("id", e.id)
            put("name", e.name)
            put("type", e.type)
            put("accountCategory", e.accountCategory)
            put("balance", e.balance)
            put("currency", e.currency)
            put("icon", e.icon)
            put("isActive", e.isActive)
            put("createdAt", e.createdAt)
            put("updatedAt", e.updatedAt)
        }
    }

    private fun jsonToAccount(obj: JSObject): AccountEntity {
        val now = System.currentTimeMillis()
        return AccountEntity(
            id = obj.getString("id") ?: UUID.randomUUID().toString(),
            name = obj.getString("name") ?: "",
            type = obj.getString("type") ?: "asset",
            accountCategory = obj.getString("accountCategory") ?: "cash",
            balance = obj.optDoubleOrNull("balance") ?: 0.0,
            currency = obj.getString("currency") ?: "INR",
            icon = obj.getString("icon") ?: "wallet",
            isActive = obj.optBoolOrNull("isActive") ?: true,
            createdAt = obj.optLongOrNull("createdAt") ?: now,
            updatedAt = now
        )
    }

    // Helper extensions for JSObject
    private fun JSObject.optDoubleOrNull(key: String): Double? {
        return try { if (has(key)) getDouble(key) else null } catch (_: Exception) { null }
    }

    private fun JSObject.optLongOrNull(key: String): Long? {
        return try { if (has(key)) getLong(key) else null } catch (_: Exception) { null }
    }

    private fun JSObject.optBoolOrNull(key: String): Boolean? {
        return try { if (has(key)) getBoolean(key) else null } catch (_: Exception) { null }
    }
}
