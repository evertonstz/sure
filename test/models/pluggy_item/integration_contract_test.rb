require "test_helper"

class PluggyItem::IntegrationContractTest < ActiveSupport::TestCase
  test "failed deletion enqueue restores the connection syncability" do
    item = pluggy_items(:one)
    DestroyJob.stubs(:perform_later).raises(RedisClient::CannotConnectError, "Connection refused")

    assert_raises(RedisClient::CannotConnectError) { item.destroy_later }

    assert_not item.reload.scheduled_for_deletion?
    assert_includes PluggyItem.syncable, item
  end

  test "sync completion leaves account card rendering to authenticated requests" do
    item = pluggy_items(:one)
    item.accounts.each { |account| account.expects(:broadcast_sync_complete) }
    item.expects(:broadcast_replace_to).never
    item.family.expects(:broadcast_sync_complete).once

    PluggyItem::SyncCompleteEvent.new(item).broadcast
  end
end
