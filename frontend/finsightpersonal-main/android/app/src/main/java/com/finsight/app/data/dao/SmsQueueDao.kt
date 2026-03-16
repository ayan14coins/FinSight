package com.finsight.app.data.dao

import androidx.room.*
import com.finsight.app.data.entities.SmsQueueEntity

@Dao
interface SmsQueueDao {

    @Query("SELECT * FROM sms_queue WHERE status = 'pending' ORDER BY received_at ASC")
    suspend fun getPending(): List<SmsQueueEntity>

    @Query("SELECT * FROM sms_queue ORDER BY received_at DESC LIMIT :limit")
    suspend fun getRecent(limit: Int = 100): List<SmsQueueEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insert(sms: SmsQueueEntity)

    @Query("UPDATE sms_queue SET status = :status, transaction_id = :txnId WHERE id = :id")
    suspend fun updateStatus(id: Long, status: String, txnId: String?)
}
